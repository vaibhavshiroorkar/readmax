//! Builds OPDS 1 Atom feeds. Pure: no files, no network.

pub struct Folder {
    pub id: i64,
    pub name: String,
}

pub struct Book {
    pub hash: String,
    pub title: String,
    pub author: Option<String>,
    pub file_name: String,
}

const NAV: &str = "application/atom+xml;profile=opds-catalog;kind=navigation";
const ACQ: &str = "application/atom+xml;profile=opds-catalog;kind=acquisition";

fn esc(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

fn wrap(id: &str, title: &str, kind: &str, entries: &str) -> String {
    format!(
        r#"<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
<id>{id}</id><title>{}</title><updated>2026-01-01T00:00:00Z</updated>
<link rel="self" href="{id}" type="{kind}"/><link rel="start" href="/opds" type="{NAV}"/>
{entries}</feed>
"#,
        esc(title)
    )
}

pub fn root(folders: &[Folder]) -> String {
    let entries: String = folders
        .iter()
        .map(|f| {
            format!(
                r#"<entry><id>/opds/{id}</id><title>{t}</title><updated>2026-01-01T00:00:00Z</updated><link rel="subsection" href="/opds/{id}" type="{ACQ}"/></entry>
"#,
                id = f.id,
                t = esc(&f.name)
            )
        })
        .collect();
    wrap("/opds", "Readmax on this PC", NAV, &entries)
}

pub fn folder(name: &str, books: &[Book]) -> String {
    let entries: String = books
        .iter()
        .map(|b| {
            let author = b
                .author
                .as_deref()
                .map(|a| format!("<author><name>{}</name></author>", esc(a)))
                .unwrap_or_default();
            format!(
                r#"<entry><id>urn:readmax:{h}</id><title>{t}</title>{author}<updated>2026-01-01T00:00:00Z</updated><link rel="http://opds-spec.org/acquisition" href="/book/{h}" type="{m}"/></entry>
"#,
                h = esc(&b.hash),
                t = esc(&b.title),
                m = mime(&b.file_name)
            )
        })
        .collect();
    wrap("/opds/folder", name, ACQ, &entries)
}

pub fn mime(file_name: &str) -> &'static str {
    let ext = file_name
        .rsplit('.')
        .next()
        .unwrap_or("")
        .to_ascii_lowercase();
    match ext.as_str() {
        "epub" => "application/epub+zip",
        "pdf" => "application/pdf",
        "mobi" => "application/x-mobipocket-ebook",
        "azw3" => "application/vnd.amazon.ebook",
        "fb2" => "application/x-fictionbook+xml",
        "cbz" => "application/vnd.comicbook+zip",
        "txt" => "text/plain",
        _ => "application/octet-stream",
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn root_links_each_folder() {
        let xml = root(&[Folder {
            id: 3,
            name: "Fiction & co".into(),
        }]);
        assert!(xml.contains(r#"href="/opds/3""#));
        assert!(xml.contains("Fiction &amp; co"));
        assert!(xml.contains("kind=navigation"));
    }

    #[test]
    fn folder_offers_each_book_by_hash() {
        let xml = folder(
            "F",
            &[Book {
                hash: "abc".into(),
                title: "<Dune>".into(),
                author: Some("Herbert".into()),
                file_name: "dune.epub".into(),
            }],
        );
        assert!(xml.contains(r#"rel="http://opds-spec.org/acquisition""#));
        assert!(xml.contains(r#"href="/book/abc""#));
        assert!(xml.contains(r#"type="application/epub+zip""#));
        assert!(xml.contains("&lt;Dune&gt;"));
        assert!(xml.contains("<name>Herbert</name>"));
    }

    #[test]
    fn knows_book_types() {
        assert_eq!(mime("a.PDF"), "application/pdf");
        assert_eq!(mime("a.cbz"), "application/vnd.comicbook+zip");
        assert_eq!(mime("a.xyz"), "application/octet-stream");
    }
}
