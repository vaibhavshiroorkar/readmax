//! EPUB metadata from the OPF package file: title, creators, series (EPUB3
//! collection, then Calibre's tags) and the cover image.

use super::zipfile::{self, IMAGE_LIMIT};
use super::{BookMeta, MetaError, SeriesInfo, clean, parse_index, parse_xml};
use roxmltree::Node;
use std::collections::HashMap;
use std::path::Path;

pub fn read(path: &Path) -> Result<BookMeta, MetaError> {
    let mut zip = zipfile::open(path)?;
    let container = zipfile::read_text(&mut zip, "META-INF/container.xml")?;
    let opf_path = parse_xml(&container)?
        .descendants()
        .find(|n| n.has_tag_name("rootfile"))
        .and_then(|n| n.attribute("full-path"))
        .map(str::to_owned)
        .ok_or_else(|| MetaError::Invalid("container.xml names no package file".into()))?;
    let opf = zipfile::read_text(&mut zip, &opf_path)?;
    let package = parse_opf(&opf)?;

    let cover = package.cover_href.and_then(|href| {
        let name = resolve(&opf_path, &href);
        zipfile::read_entry(&mut zip, &name, IMAGE_LIMIT).ok()
    });
    Ok(BookMeta {
        title: package.title,
        authors: package.authors,
        series: package.series,
        page_count: None,
        cover,
    })
}

#[derive(Debug, Default, PartialEq)]
struct Package {
    title: Option<String>,
    authors: Vec<String>,
    series: Option<SeriesInfo>,
    cover_href: Option<String>,
}

fn parse_opf(text: &str) -> Result<Package, MetaError> {
    let doc = parse_xml(text)?;
    let named = |name: &str| -> Vec<Node> {
        doc.descendants()
            .filter(|n| n.is_element() && n.tag_name().name() == name)
            .collect()
    };
    let text_of = |n: &Node| {
        // descendants() includes the node itself, so take text nodes only.
        clean(
            &n.descendants()
                .filter(|d| d.is_text())
                .filter_map(|d| d.text())
                .collect::<String>(),
        )
    };

    let title = named("title").first().and_then(text_of);
    let creators = named("creator");
    // Prefer creators marked as authors when roles are given (EPUB2 opf:role).
    let authors_only: Vec<_> = creators
        .iter()
        .filter(|n| role(n).is_none_or(|r| r == "aut"))
        .filter_map(text_of)
        .collect();

    let metas = named("meta");
    let attr = |n: &Node, a: &str| n.attribute(a).map(str::to_owned);
    // EPUB3: <meta property="collection-type" refines="#id">series</meta> etc.
    let mut refines: HashMap<(String, String), String> = HashMap::new();
    for m in &metas {
        if let (Some(target), Some(prop), Some(value)) =
            (attr(m, "refines"), attr(m, "property"), text_of(m))
        {
            refines.insert((target.trim_start_matches('#').to_owned(), prop), value);
        }
    }
    let epub3 = metas.iter().find_map(|m| {
        if m.attribute("property") != Some("belongs-to-collection") {
            return None;
        }
        let id = m.attribute("id").unwrap_or_default().to_owned();
        let kind = refines.get(&(id.clone(), "collection-type".into()));
        if kind.is_some_and(|k| k != "series") {
            return None;
        }
        Some(SeriesInfo {
            name: text_of(m)?,
            index: refines
                .get(&(id, "group-position".into()))
                .and_then(|s| parse_index(s)),
            source: "epub3",
        })
    });
    let content = |name: &str| {
        metas
            .iter()
            .find(|m| m.attribute("name") == Some(name))
            .and_then(|m| m.attribute("content"))
            .and_then(clean)
    };
    let calibre = content("calibre:series").map(|name| SeriesInfo {
        name,
        index: content("calibre:series_index").and_then(|s| parse_index(&s)),
        source: "calibre",
    });

    Ok(Package {
        title,
        authors: authors_only,
        series: epub3.or(calibre),
        cover_href: cover_href(&doc, content("cover")),
    })
}

fn role(n: &Node) -> Option<String> {
    n.attributes()
        .find(|a| a.name() == "role")
        .map(|a| a.value().to_owned())
}

/// EPUB3 `properties="cover-image"`, then EPUB2 `<meta name="cover">`, then a
/// manifest image whose id or href says cover.
fn cover_href(doc: &roxmltree::Document, cover_id: Option<String>) -> Option<String> {
    let items: Vec<Node> = doc
        .descendants()
        .filter(|n| n.is_element() && n.tag_name().name() == "item")
        .collect();
    let is_image = |n: &&Node| {
        n.attribute("media-type")
            .is_some_and(|t| t.starts_with("image/"))
    };
    let href = |n: &Node| n.attribute("href").map(str::to_owned);
    items
        .iter()
        .find(|n| {
            n.attribute("properties")
                .is_some_and(|p| p.split_whitespace().any(|p| p == "cover-image"))
        })
        .or_else(|| {
            let id = cover_id.as_deref()?;
            items.iter().find(|n| n.attribute("id") == Some(id))
        })
        .or_else(|| {
            items.iter().filter(is_image).find(|n| {
                let id = n.attribute("id").unwrap_or_default().to_lowercase();
                let h = n.attribute("href").unwrap_or_default().to_lowercase();
                id.contains("cover") || h.contains("cover")
            })
        })
        .and_then(href)
}

/// Resolves a manifest href against the OPF's folder inside the archive.
fn resolve(opf_path: &str, href: &str) -> String {
    let href = percent_decode(href.split('#').next().unwrap_or_default());
    let mut parts: Vec<&str> = opf_path.split('/').collect();
    parts.pop();
    for seg in href.split('/') {
        match seg {
            "" | "." => {}
            ".." => {
                parts.pop();
            }
            s => parts.push(s),
        }
    }
    parts.join("/")
}

fn percent_decode(s: &str) -> String {
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        // Bytes, not str slices: a '%' before a multi-byte character must not
        // split it.
        if bytes[i] == b'%'
            && let (Some(hi), Some(lo)) = (
                bytes.get(i + 1).and_then(|c| (*c as char).to_digit(16)),
                bytes.get(i + 2).and_then(|c| (*c as char).to_digit(16)),
            )
        {
            out.push((hi * 16 + lo) as u8);
            i += 3;
            continue;
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

#[cfg(test)]
mod tests {
    use super::super::zipfile::testing::{png, write_zip};
    use super::*;

    const CONTAINER: &str = r#"<?xml version="1.0"?>
<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0">
  <rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>"#;

    #[test]
    fn epub3_collection_wins_over_calibre() {
        let opf = r##"<package xmlns="http://www.idpf.org/2007/opf" version="3.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:title>  The   Fellowship &amp; Friends </dc:title>
    <dc:creator>J. R. R. Tolkien</dc:creator>
    <meta property="belongs-to-collection" id="c1">The Lord of the Rings</meta>
    <meta refines="#c1" property="collection-type">series</meta>
    <meta refines="#c1" property="group-position">1</meta>
    <meta name="calibre:series" content="LOTR"/>
  </metadata>
  <manifest><item id="i" href="images/front%20cover.png" media-type="image/png" properties="cover-image"/></manifest>
</package>"##;
        let p = parse_opf(opf).unwrap();
        assert_eq!(p.title.as_deref(), Some("The Fellowship & Friends"));
        assert_eq!(p.authors, ["J. R. R. Tolkien"]);
        assert_eq!(
            p.series,
            Some(SeriesInfo {
                name: "The Lord of the Rings".into(),
                index: Some(1.0),
                source: "epub3"
            })
        );
        assert_eq!(p.cover_href.as_deref(), Some("images/front%20cover.png"));
    }

    #[test]
    fn calibre_series_and_epub2_cover_and_roles() {
        let opf = r#"<?xml version="1.0"?>
<package xmlns="http://www.idpf.org/2007/opf" xmlns:opf="http://www.idpf.org/2007/opf" version="2.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:title>Leviathan Wakes</dc:title>
    <dc:creator opf:role="aut">James S. A. Corey</dc:creator>
    <dc:creator opf:role="ill">Someone Else</dc:creator>
    <meta name="calibre:series" content="The Expanse"/>
    <meta name="calibre:series_index" content="1.5"/>
    <meta name="cover" content="cov"/>
  </metadata>
  <manifest><item id="cov" href="../cover.jpg" media-type="image/jpeg"/></manifest>
</package>"#;
        let p = parse_opf(opf).unwrap();
        assert_eq!(p.authors, ["James S. A. Corey"]);
        let s = p.series.unwrap();
        assert_eq!(
            (s.name.as_str(), s.index, s.source),
            ("The Expanse", Some(1.5), "calibre")
        );
        assert_eq!(p.cover_href.as_deref(), Some("../cover.jpg"));
    }

    #[test]
    fn resolves_hrefs_inside_the_archive() {
        assert_eq!(
            resolve("OEBPS/content.opf", "images/a%20b.png"),
            "OEBPS/images/a b.png"
        );
        assert_eq!(resolve("OEBPS/content.opf", "../cover.jpg"), "cover.jpg");
        assert_eq!(resolve("content.opf", "./x.png#frag"), "x.png");
        assert_eq!(resolve("content.opf", "%é%2"), "%é%2");
    }

    #[test]
    fn reads_a_whole_epub_with_its_cover() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("b.epub");
        let opf = r#"<package xmlns="http://www.idpf.org/2007/opf" version="3.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>T</dc:title></metadata>
  <manifest><item id="c" href="img/c.png" media-type="image/png" properties="cover-image"/></manifest>
</package>"#;
        let cover = png();
        write_zip(
            &path,
            &[
                ("mimetype", b"application/epub+zip"),
                ("META-INF/container.xml", CONTAINER.as_bytes()),
                ("OEBPS/content.opf", opf.as_bytes()),
                ("OEBPS/img/c.png", &cover),
            ],
        );
        let meta = read(&path).unwrap();
        assert_eq!(meta.title.as_deref(), Some("T"));
        assert_eq!(meta.cover, Some(cover));
    }
}
