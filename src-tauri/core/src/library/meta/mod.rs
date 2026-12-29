//! Metadata read from book files during import: title, authors, series, page
//! count, and the cover image bytes. Books are untrusted input, so every read
//! from an archive has a size cap.

mod cbz;
mod epub;
mod fb2;
mod mobi;
mod pdf;
mod zipfile;

use std::io::{Read, Seek};
use std::path::Path;

/// A book's bytes: a file, or a file picked in a browser.
pub trait ReadSeek: Read + Seek {}
impl<T: Read + Seek> ReadSeek for T {}

type Source = Box<dyn ReadSeek>;

#[derive(Debug, Clone, PartialEq)]
pub struct SeriesInfo {
    pub name: String,
    pub index: Option<f64>,
    /// epub3, calibre, comicinfo, fb2, filename or folder.
    pub source: &'static str,
}

#[derive(Debug, Default, PartialEq)]
pub struct BookMeta {
    pub title: Option<String>,
    pub authors: Vec<String>,
    pub series: Option<SeriesInfo>,
    pub page_count: Option<i64>,
    /// Encoded image (JPEG, PNG, ...) to make the cover thumbnail from. PDF
    /// covers are rendered by PDF.js in the page instead.
    pub cover: Option<Vec<u8>>,
}

#[derive(Debug, thiserror::Error)]
pub enum MetaError {
    #[error("{0}")]
    Io(#[from] std::io::Error),
    #[error("bad archive: {0}")]
    Zip(#[from] zip::result::ZipError),
    #[error("bad XML: {0}")]
    Xml(#[from] roxmltree::Error),
    #[error("bad PDF: {0}")]
    Pdf(#[from] lopdf::Error),
    #[error("{0}")]
    Invalid(String),
}

pub fn read_meta(path: &Path, format: &str) -> Result<BookMeta, MetaError> {
    read_meta_from(Box::new(crate::library::source::open_path(path)?), format)
}

pub fn read_meta_from(file: Box<dyn ReadSeek>, format: &str) -> Result<BookMeta, MetaError> {
    match format {
        "epub" => epub::read(file),
        "cbz" => cbz::read(file),
        "pdf" => pdf::read(file),
        "mobi" | "azw" | "azw3" => mobi::read(file),
        "fb2" => fb2::read(file),
        "fbz" => fb2::read_zipped(file),
        other => Err(MetaError::Invalid(format!("not a book format: {other}"))),
    }
}

/// Trims a metadata string; empty means absent.
fn clean(s: &str) -> Option<String> {
    let s = s.split_whitespace().collect::<Vec<_>>().join(" ");
    (!s.is_empty()).then_some(s)
}

fn parse_index(s: &str) -> Option<f64> {
    s.trim().parse::<f64>().ok().filter(|n| n.is_finite())
}

fn parse_xml(text: &str) -> Result<roxmltree::Document<'_>, roxmltree::Error> {
    let opts = roxmltree::ParsingOptions {
        allow_dtd: true,
        ..Default::default()
    };
    roxmltree::Document::parse_with_options(text, opts)
}

#[cfg(any(test, feature = "testing"))]
pub fn testing_png() -> Vec<u8> {
    zipfile::testing::png()
}

/// A small MOBI book with an EXTH author and, when given, a cover record.
#[cfg(any(test, feature = "testing"))]
pub fn testing_mobi(title: &str, author: &str, cover: Option<&[u8]>, encryption: u16) -> Vec<u8> {
    mobi::testing::build(&mobi::testing::Book {
        title,
        authors: &[author],
        cover,
        encryption,
    })
}

#[cfg(any(test, feature = "testing"))]
pub fn testing_fb2(cover: &[u8]) -> String {
    fb2::testing::book(cover)
}

#[cfg(any(test, feature = "testing"))]
pub fn testing_zip(path: &Path, entries: &[(&str, &[u8])]) {
    zipfile::testing::write_zip(path, entries)
}

#[cfg(test)]
pub fn testing_pdf(path: &Path, pages: usize) {
    pdf::testing::write(path, pages)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Cursor;

    /// A browser has the bytes of a picked file, and no path.
    #[test]
    fn every_format_reads_the_same_from_bytes_as_from_a_path() {
        let dir = tempfile::tempdir().unwrap();
        let png = testing_png();
        let fb2 = testing_fb2(&png);
        let file = |name: &str| dir.path().join(name);
        testing_zip(
            &file("b.epub"),
            &[
                (
                    "META-INF/container.xml",
                    br#"<container><rootfiles><rootfile full-path="p.opf"/></rootfiles></container>"#,
                ),
                (
                    "p.opf",
                    br#"<package xmlns:dc="http://purl.org/dc/elements/1.1/"><metadata>
                        <dc:title>Dune</dc:title><dc:creator>Herbert</dc:creator>
                        </metadata><manifest/></package>"#,
                ),
            ],
        );
        testing_zip(&file("b.cbz"), &[("1.png", png.as_slice())]);
        testing_zip(&file("b.fbz"), &[("b.fb2", fb2.as_bytes())]);
        testing_pdf(&file("b.pdf"), 3);
        std::fs::write(file("b.fb2"), &fb2).unwrap();
        let mobi = testing_mobi("Emma", "Austen", Some(&png), 0);
        for format in ["mobi", "azw", "azw3"] {
            std::fs::write(file(&format!("b.{format}")), &mobi).unwrap();
        }

        for format in crate::books::BOOK_FORMATS {
            let path = file(&format!("b.{format}"));
            let from_path = read_meta(&path, format).unwrap();
            assert_ne!(from_path, BookMeta::default(), "{format}");
            let bytes = Cursor::new(std::fs::read(&path).unwrap());
            let from_bytes = read_meta_from(Box::new(bytes), format).unwrap();
            assert_eq!(from_bytes, from_path, "{format}");
        }
    }
}
