//! FictionBook 2 (FB2): one XML file with the cover as a base64 <binary>.
//! FBZ is a zip holding one FB2. Older Russian books declare windows-1251,
//! so the text is decoded by its XML declaration.

use super::zipfile;
use super::{BookMeta, MetaError, SeriesInfo, clean, parse_index, parse_xml};
use base64::Engine;
use std::io::Read;
use std::path::Path;

/// FB2 files carry their images inline, so they run larger than plain XML.
const FB2_LIMIT: u64 = 64 * 1024 * 1024;

pub fn read(path: &Path) -> Result<BookMeta, MetaError> {
    let mut bytes = Vec::new();
    crate::library::source::open_path(path)?
        .take(FB2_LIMIT + 1)
        .read_to_end(&mut bytes)?;
    if bytes.len() as u64 > FB2_LIMIT {
        return Err(MetaError::Invalid(format!("over {FB2_LIMIT} bytes")));
    }
    parse(&bytes)
}

pub fn read_zipped(path: &Path) -> Result<BookMeta, MetaError> {
    let mut zip = zipfile::open(path)?;
    let names = zip
        .file_names()
        .map(|n| n.map(|n| n.into_owned()))
        .collect::<Result<Vec<String>, _>>()?;
    let name = names
        .into_iter()
        .find(|n| n.to_ascii_lowercase().ends_with(".fb2"))
        .ok_or_else(|| MetaError::Invalid("no .fb2 file inside".into()))?;
    parse(&zipfile::read_entry(&mut zip, &name, FB2_LIMIT)?)
}

fn parse(bytes: &[u8]) -> Result<BookMeta, MetaError> {
    let text = decode(bytes);
    let doc = parse_xml(&text)?;
    let Some(info) = doc.descendants().find(|n| n.has_tag_name("title-info")) else {
        return Ok(BookMeta::default());
    };
    let child = |name: &str| info.children().find(|n| n.has_tag_name(name));
    let authors = info
        .children()
        .filter(|n| n.has_tag_name("author"))
        .filter_map(author_name)
        .collect();
    let series = child("sequence").and_then(|s| {
        Some(SeriesInfo {
            name: clean(s.attribute("name")?)?,
            index: s.attribute("number").and_then(parse_index),
            source: "fb2",
        })
    });
    let cover = child("coverpage")
        .and_then(|c| c.descendants().find(|n| n.has_tag_name("image")))
        .and_then(|img| img.attributes().find(|a| a.name() == "href"))
        .and_then(|href| href.value().strip_prefix('#').map(str::to_owned))
        .and_then(|id| {
            doc.descendants()
                .find(|n| n.has_tag_name("binary") && n.attribute("id") == Some(id.as_str()))
        })
        .and_then(|bin| {
            let b64: String = bin.text()?.split_whitespace().collect();
            base64::engine::general_purpose::STANDARD.decode(b64).ok()
        });
    Ok(BookMeta {
        title: child("book-title").and_then(|n| n.text()).and_then(clean),
        authors,
        series,
        page_count: None,
        cover,
    })
}

fn author_name(a: roxmltree::Node) -> Option<String> {
    let part = |name: &str| {
        a.children()
            .find(|n| n.has_tag_name(name))
            .and_then(|n| n.text())
            .and_then(clean)
    };
    let full: Vec<String> = ["first-name", "middle-name", "last-name"]
        .iter()
        .filter_map(|p| part(p))
        .collect();
    if full.is_empty() {
        part("nickname")
    } else {
        Some(full.join(" "))
    }
}

/// Decodes by the XML declaration's encoding; UTF-8 when it names none.
fn decode(bytes: &[u8]) -> String {
    let head = String::from_utf8_lossy(&bytes[..bytes.len().min(200)]);
    let label = head
        .split("encoding=")
        .nth(1)
        .and_then(|rest| {
            let quote = rest.chars().next()?;
            rest[1..].split(quote).next()
        })
        .unwrap_or("utf-8");
    let encoding = encoding_rs::Encoding::for_label(label.as_bytes()).unwrap_or(encoding_rs::UTF_8);
    encoding.decode(bytes).0.into_owned()
}

#[cfg(any(test, feature = "testing"))]
pub mod testing {
    use base64::Engine;

    /// A small FB2 book with one author, a series and a cover.
    pub fn book(cover: &[u8]) -> String {
        let b64 = base64::engine::general_purpose::STANDARD.encode(cover);
        format!(
            r##"<?xml version="1.0" encoding="utf-8"?>
<FictionBook xmlns="http://www.gribuser.ru/xml/fictionbook/2.0" xmlns:l="http://www.w3.org/1999/xlink">
<description><title-info>
  <author><first-name>Lewis</first-name><last-name>Carroll</last-name></author>
  <author><nickname>Tenniel</nickname></author>
  <book-title>Alice in Wonderland</book-title>
  <coverpage><image l:href="#cover.png"/></coverpage>
  <sequence name="Alice" number="1"/>
</title-info></description>
<body><section><p>Down the rabbit hole.</p></section></body>
<binary id="cover.png" content-type="image/png">
{b64}
</binary>
</FictionBook>"##
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_title_authors_series_and_cover() {
        let png = super::super::testing_png();
        let m = parse(testing::book(&png).as_bytes()).unwrap();
        assert_eq!(m.title.as_deref(), Some("Alice in Wonderland"));
        assert_eq!(m.authors, ["Lewis Carroll", "Tenniel"]);
        let s = m.series.unwrap();
        assert_eq!(
            (s.name.as_str(), s.index, s.source),
            ("Alice", Some(1.0), "fb2")
        );
        assert_eq!(m.cover, Some(png));
    }

    #[test]
    fn decodes_windows_1251() {
        // "Война и мир" in windows-1251.
        let title = encoding_rs::WINDOWS_1251.encode("Война и мир").0;
        let mut xml = br#"<?xml version="1.0" encoding="windows-1251"?>
<FictionBook><description><title-info><book-title>"#
            .to_vec();
        xml.extend_from_slice(&title);
        xml.extend_from_slice(b"</book-title></title-info></description></FictionBook>");
        let m = parse(&xml).unwrap();
        assert_eq!(m.title.as_deref(), Some("Война и мир"));
    }

    #[test]
    fn reads_the_fb2_inside_an_fbz() {
        let png = super::super::testing_png();
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("alice.fbz");
        let book = testing::book(&png);
        super::super::testing_zip(&path, &[("Alice.FB2", book.as_bytes())]);
        let m = read_zipped(&path).unwrap();
        assert_eq!(m.title.as_deref(), Some("Alice in Wonderland"));
        assert_eq!(m.cover, Some(png));
    }

    #[test]
    fn an_fbz_without_fb2_is_an_error() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("empty.fbz");
        super::super::testing_zip(&path, &[("readme.txt", b"x")]);
        assert!(read_zipped(&path).is_err());
    }
}
