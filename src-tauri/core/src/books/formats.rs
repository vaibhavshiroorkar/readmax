//! Which files Readmax opens, and what it notes about one.

use crate::error::{Error, Result};
use crate::library::source::{self, format_of};
use std::path::Path;

/// Formats Readmax opens, by file extension: EPUB, PDF, CBZ comics, Kindle
/// books without DRM (MOBI, AZW, AZW3) and FictionBook (FB2, zipped FBZ).
pub const BOOK_FORMATS: &[&str] = &["epub", "pdf", "cbz", "mobi", "azw", "azw3", "fb2", "fbz"];
/// The formats as people name them, for messages. The page keeps the same
/// text in src/library/formats.ts.
pub const FORMAT_NAMES: &str = "EPUB, PDF, CBZ, MOBI, AZW3 and FB2";

/// What the library keeps about a file opened on its own. Rescans use the
/// size and the modified time (ms) to skip unchanged files.
#[derive(Debug, PartialEq)]
pub struct FileInfo {
    /// The name as the file's provider gives it.
    pub name: String,
    pub size: i64,
    pub mtime: i64,
    pub format: String,
}

/// The format comes from the file's name as its provider gives it, since an
/// Android URI may hold no name at all.
pub fn file_info(path: &Path) -> Result<FileInfo> {
    let entry = source::stat(&path.to_string_lossy())?;
    let format = format_of(&entry.name);
    if !BOOK_FORMATS.contains(&format.as_str()) {
        return Err(Error::Internal(format!(
            "Readmax opens {} files, and cannot tell what \"{}\" is",
            FORMAT_NAMES, entry.name
        )));
    }
    Ok(FileInfo {
        name: entry.name,
        size: entry.size,
        mtime: entry.mtime,
        format,
    })
}
