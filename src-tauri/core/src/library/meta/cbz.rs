//! CBZ comics: ComicInfo.xml (the ComicRack format) and the first page as the
//! cover.

use super::zipfile::{self, IMAGE_LIMIT, is_image, natural_cmp};
use super::{BookMeta, MetaError, SeriesInfo, Source, clean, parse_index, parse_xml};

pub fn read(file: Source) -> Result<BookMeta, MetaError> {
    let mut zip = zipfile::open(file)?;
    let names = zip
        .file_names()
        .map(|n| n.map(|n| n.into_owned()))
        .collect::<Result<Vec<String>, _>>()?;

    let mut meta = match names
        .iter()
        .find(|n| n.eq_ignore_ascii_case("ComicInfo.xml"))
    {
        Some(name) => zipfile::read_text(&mut zip, name)
            .and_then(|text| parse_comic_info(&text))
            .unwrap_or_else(|error| {
                log::warn!("Unreadable ComicInfo.xml: {error}");
                BookMeta::default()
            }),
        None => BookMeta::default(),
    };

    let mut pages: Vec<&String> = names
        .iter()
        .filter(|n| is_image(n) && !n.starts_with("__MACOSX/") && !hidden(n))
        .collect();
    pages.sort_by(|a, b| natural_cmp(a, b));
    if meta.page_count.is_none() && !pages.is_empty() {
        meta.page_count = Some(pages.len() as i64);
    }
    if let Some(first) = pages.first() {
        meta.cover = zipfile::read_entry(&mut zip, first, IMAGE_LIMIT).ok();
    }
    Ok(meta)
}

fn hidden(name: &str) -> bool {
    name.rsplit('/').next().is_some_and(|f| f.starts_with('.'))
}

fn parse_comic_info(text: &str) -> Result<BookMeta, MetaError> {
    let doc = parse_xml(text)?;
    let field = |name: &str| {
        doc.root_element()
            .children()
            .find(|n| n.has_tag_name(name))
            .and_then(|n| n.text())
            .and_then(clean)
    };
    let series = field("Series").map(|name| SeriesInfo {
        name,
        index: field("Number")
            .or_else(|| field("Volume"))
            .and_then(|n| parse_index(&n)),
        source: "comicinfo",
    });
    let authors = field("Writer")
        .map(|w| w.split(',').filter_map(clean).collect())
        .unwrap_or_default();
    Ok(BookMeta {
        title: field("Title"),
        authors,
        series,
        page_count: field("PageCount").and_then(|n| n.parse().ok()),
        cover: None,
    })
}

#[cfg(test)]
mod tests {
    use super::super::zipfile::testing::{png, write_zip};
    use crate::library::meta::read_meta;

    #[test]
    fn comic_info_and_first_page_cover() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("saga.cbz");
        let info = br#"<?xml version="1.0"?>
<ComicInfo><Title>Chapter One</Title><Series>Saga</Series><Number>1</Number>
<Writer>Brian K. Vaughan, Fiona Staples</Writer></ComicInfo>"#;
        let cover = png();
        write_zip(
            &path,
            &[
                ("page 10.png", b"not this one"),
                ("ComicInfo.xml", info),
                ("__MACOSX/._page 2.png", b"junk"),
                ("page 2.png", &cover),
            ],
        );
        let m = read_meta(&path, "cbz").unwrap();
        assert_eq!(m.title.as_deref(), Some("Chapter One"));
        assert_eq!(m.authors, ["Brian K. Vaughan", "Fiona Staples"]);
        let s = m.series.unwrap();
        assert_eq!(
            (s.name.as_str(), s.index, s.source),
            ("Saga", Some(1.0), "comicinfo")
        );
        assert_eq!(m.page_count, Some(2));
        assert_eq!(m.cover, Some(cover));
    }

    #[test]
    fn plain_cbz_without_comic_info() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("x.cbz");
        write_zip(&path, &[("01.jpg", b"a"), ("02.jpg", b"b")]);
        let m = read_meta(&path, "cbz").unwrap();
        assert!(m.series.is_none() && m.title.is_none());
        assert_eq!(m.cover.as_deref(), Some(&b"a"[..]));
    }
}
