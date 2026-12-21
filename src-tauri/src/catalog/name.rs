//! What a downloaded book is called on disk, and which links Readmax fetches.

use crate::error::{Error, Result};

/// Book files Readmax opens, by the MIME types catalogs give them.
pub fn extension(mime: &str, url: &str) -> Option<&'static str> {
    let mime = mime
        .split(';')
        .next()
        .unwrap_or("")
        .trim()
        .to_ascii_lowercase();
    match mime.as_str() {
        "application/epub+zip" => return Some("epub"),
        "application/pdf" => return Some("pdf"),
        "application/vnd.comicbook+zip" | "application/x-cbz" => return Some("cbz"),
        _ => {}
    }
    // Some servers say application/octet-stream; trust the link's own name.
    let path = url
        .split(['?', '#'])
        .next()
        .unwrap_or("")
        .to_ascii_lowercase();
    crate::books::BOOK_FORMATS
        .iter()
        .copied()
        .find(|ext| path.ends_with(&format!(".{ext}")))
}

/// Only web links: a catalog must not make Readmax read local files.
pub fn check_url(url: &str) -> Result<()> {
    let lower = url.trim().to_ascii_lowercase();
    if lower.starts_with("https://") || lower.starts_with("http://") {
        Ok(())
    } else {
        Err(Error::Internal(format!("not a web link: {url}")))
    }
}

const MAX_STEM: usize = 120;

/// "Author - Title.ext", safe on Windows and Android: no reserved
/// characters or names, no trailing dots or spaces, not too long.
pub fn file_name(title: &str, author: Option<&str>, ext: &str) -> String {
    let clean = |s: &str| -> String {
        let replaced: String = s
            .chars()
            .map(|c| {
                if c.is_control() || r#"<>:"/\|?*"#.contains(c) {
                    ' '
                } else {
                    c
                }
            })
            .collect();
        replaced.split_whitespace().collect::<Vec<_>>().join(" ")
    };
    let title = clean(title);
    let author = author.map(clean).filter(|a| !a.is_empty());
    let mut stem = match (author, title.is_empty()) {
        (Some(a), false) => format!("{a} - {title}"),
        (None, false) => title,
        (Some(a), true) => a,
        (None, true) => "Book".to_string(),
    };
    if stem.chars().count() > MAX_STEM {
        stem = stem.chars().take(MAX_STEM).collect();
    }
    let mut stem = stem.trim_end_matches(['.', ' ']).to_string();
    let base = stem.split('.').next().unwrap_or("").to_ascii_uppercase();
    let reserved = ["CON", "PRN", "AUX", "NUL"].contains(&base.as_str())
        || ((base.starts_with("COM") || base.starts_with("LPT"))
            && base.len() == 4
            && base.as_bytes()[3].is_ascii_digit());
    if stem.is_empty() || reserved {
        stem = format!("Book {stem}").trim_end().to_string();
    }
    format!("{stem}.{ext}")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn knows_book_types() {
        assert_eq!(extension("application/epub+zip", "x"), Some("epub"));
        assert_eq!(
            extension("application/pdf; charset=binary", "x"),
            Some("pdf")
        );
        assert_eq!(extension("application/x-cbz", "x"), Some("cbz"));
        assert_eq!(
            extension("application/octet-stream", "https://a.b/c/book.EPUB?x=1"),
            Some("epub")
        );
        assert_eq!(extension("text/html", "https://a.b/details/x"), None);
        assert_eq!(
            extension("application/x-mobipocket-ebook", "https://a.b/x.mobi"),
            Some("mobi")
        );
        assert_eq!(
            extension("application/octet-stream", "https://a.b/x.kfx"),
            None
        );
    }

    #[test]
    fn fetches_only_web_links() {
        assert!(check_url("https://www.gutenberg.org/ebooks.opds/").is_ok());
        assert!(check_url("http://192.168.1.5:8080/opds").is_ok());
        assert!(check_url("file:///C:/Windows/win.ini").is_err());
        assert!(check_url("content://x").is_err());
    }

    #[test]
    fn names_files_safely() {
        assert_eq!(
            file_name("Pride and Prejudice", Some("Austen, Jane"), "epub"),
            "Austen, Jane - Pride and Prejudice.epub"
        );
        assert_eq!(file_name("What? A/B: \"C\"", None, "pdf"), "What A B C.pdf");
        assert_eq!(file_name("  ", None, "epub"), "Book.epub");
        assert_eq!(file_name("Etc...", None, "epub"), "Etc.epub");
        assert_eq!(file_name("con", None, "epub"), "Book con.epub");
        assert_eq!(file_name("COM1", Some(""), "cbz"), "Book COM1.cbz");
        let long = file_name(&"x".repeat(300), None, "epub");
        assert_eq!(long.chars().count(), MAX_STEM + 5);
    }
}
