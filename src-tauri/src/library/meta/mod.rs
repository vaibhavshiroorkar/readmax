//! Metadata read from book files during import: title, authors, series, page
//! count, and the cover image bytes. Books are untrusted input, so every read
//! from an archive has a size cap.

mod cbz;
mod epub;
mod fb2;
mod mobi;
mod pdf;
mod zipfile;

use std::path::Path;

#[derive(Debug, Clone, PartialEq)]
pub struct SeriesInfo {
    pub name: String,
    pub index: Option<f64>,
    /// epub3, calibre, comicinfo, fb2, filename or folder.
    pub source: &'static str,
}

#[derive(Debug, Default)]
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
    match format {
        "epub" => epub::read(path),
        "cbz" => cbz::read(path),
        "pdf" => pdf::read(path),
        "mobi" | "azw" | "azw3" => mobi::read(path),
        "fb2" => fb2::read(path),
        "fbz" => fb2::read_zipped(path),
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
