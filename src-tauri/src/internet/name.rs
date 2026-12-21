//! What a book downloaded from a site is called. The site suggests a name
//! (its `Content-Disposition`, or the link); Readmax keeps book formats only
//! and cleans the name with the catalog's rules.

use percent_encoding::percent_decode_str;

use crate::books::BOOK_FORMATS;
use crate::catalog::name::{extension, file_name};

// Android only: on Windows, WebView2 reads the header and the link itself.
#[cfg_attr(desktop, allow(dead_code))]
fn decode(s: &str) -> String {
    percent_decode_str(s).decode_utf8_lossy().into_owned()
}

/// The file name a `Content-Disposition` header gives, if any. Prefers the
/// UTF-8 `filename*` form (RFC 6266) over plain `filename`.
#[cfg_attr(desktop, allow(dead_code))]
pub fn disposition_name(header: &str) -> Option<String> {
    let mut plain = None;
    let mut extended = None;
    for part in header.split(';') {
        let Some((key, value)) = part.split_once('=') else {
            continue;
        };
        let value = value.trim();
        match key.trim().to_ascii_lowercase().as_str() {
            // charset'language'percent-encoded
            "filename*" => extended = value.splitn(3, '\'').nth(2).map(decode),
            "filename" => plain = Some(value.trim_matches('"').to_string()),
            _ => {}
        }
    }
    extended
        .filter(|n| !n.is_empty())
        .or(plain)
        .filter(|n| !n.is_empty())
}

/// The name the site suggests: its header's, else the link's last part.
#[cfg_attr(desktop, allow(dead_code))]
pub fn suggested_name(url: &str, disposition: Option<&str>) -> String {
    if let Some(name) = disposition.and_then(disposition_name) {
        return name;
    }
    let path = url.split(['?', '#']).next().unwrap_or("");
    let after_host = path.split_once("://").map_or(path, |(_, rest)| rest);
    match after_host.split_once('/') {
        Some((_, rest)) => decode(rest.rsplit('/').next().unwrap_or("")),
        None => String::new(),
    }
}

/// The name to save a download under, or None when it is not a book
/// Readmax opens. `mime` is the type the server gave, when known.
pub fn book_file_name(suggested: &str, mime: Option<&str>, url: &str) -> Option<String> {
    let own = suggested.rsplit_once('.').and_then(|(stem, ext)| {
        let ext = ext.to_ascii_lowercase();
        BOOK_FORMATS
            .iter()
            .find(|known| **known == ext)
            .map(|known| (stem, *known))
    });
    let (stem, ext) = match own {
        Some(found) => found,
        None => (suggested, extension(mime.unwrap_or(""), url)?),
    };
    Some(file_name(stem, None, ext))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_disposition_names() {
        assert_eq!(
            disposition_name(r#"attachment; filename="Alice in Wonderland.epub""#).as_deref(),
            Some("Alice in Wonderland.epub")
        );
        assert_eq!(
            disposition_name("attachment; filename=pg11.epub").as_deref(),
            Some("pg11.epub")
        );
        assert_eq!(
            disposition_name(
                r#"attachment; filename="fallback.epub"; filename*=UTF-8''Caf%C3%A9%20Society.epub"#
            )
            .as_deref(),
            Some("Café Society.epub")
        );
        assert_eq!(disposition_name("inline").as_deref(), None);
        assert_eq!(
            disposition_name(r#"attachment; filename="""#).as_deref(),
            None
        );
    }

    #[test]
    fn suggests_from_header_then_link() {
        assert_eq!(
            suggested_name(
                "https://a.b/get?id=1",
                Some(r#"attachment; filename="X.pdf""#)
            ),
            "X.pdf"
        );
        assert_eq!(
            suggested_name("https://a.b/files/My%20Book.epub?token=9#x", None),
            "My Book.epub"
        );
        assert_eq!(
            suggested_name("https://a.b/files/My%20Book.epub", Some("inline")),
            "My Book.epub"
        );
        assert_eq!(suggested_name("https://a.b/", None), "");
    }

    #[test]
    fn keeps_books_only() {
        assert_eq!(
            book_file_name("pg11.epub", None, "https://x/pg11.epub").as_deref(),
            Some("pg11.epub")
        );
        assert_eq!(
            book_file_name("A: B?.PDF", None, "https://x/y").as_deref(),
            Some("A B.pdf")
        );
        assert_eq!(
            book_file_name("setup.exe", None, "https://x/setup.exe"),
            None
        );
        assert_eq!(
            book_file_name("notes.zip", Some("application/zip"), "https://x/n.zip"),
            None
        );
        assert_eq!(
            book_file_name("book.mobi", None, "https://x/book.mobi").as_deref(),
            Some("book.mobi")
        );
        assert_eq!(book_file_name("book.kfx", None, "https://x/book.kfx"), None);
    }

    #[test]
    fn falls_back_to_the_type_when_the_name_has_none() {
        assert_eq!(
            book_file_name(
                "download",
                Some("application/epub+zip"),
                "https://x/get?id=7"
            )
            .as_deref(),
            Some("download.epub")
        );
        assert_eq!(
            book_file_name("", Some("application/pdf"), "https://x/get").as_deref(),
            Some("Book.pdf")
        );
        assert_eq!(
            book_file_name("download", Some("text/html"), "https://x/get"),
            None
        );
    }

    #[test]
    fn never_keeps_a_path_from_the_site() {
        assert_eq!(
            book_file_name(r"..\..\Windows\evil.epub", None, "https://x/").as_deref(),
            Some(".. .. Windows evil.epub")
        );
        assert_eq!(
            book_file_name("../../etc/evil.epub", None, "https://x/").as_deref(),
            Some(".. .. etc evil.epub")
        );
    }
}
