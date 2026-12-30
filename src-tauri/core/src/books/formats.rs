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
    file_info_of(&entry.name, entry.size, entry.mtime)
}

/// `file_info` for a file that has no path, such as one picked in a browser.
pub fn file_info_of(name: &str, size: i64, mtime: i64) -> Result<FileInfo> {
    let format = format_of(name);
    if !BOOK_FORMATS.contains(&format.as_str()) {
        return Err(Error::Internal(format!(
            "Readmax opens {FORMAT_NAMES} files, and cannot tell what \"{name}\" is"
        )));
    }
    Ok(FileInfo {
        name: name.to_owned(),
        size,
        mtime,
        format,
    })
}

/// A name not yet taken in a folder: "Dune.epub", then "Dune (2).epub".
pub fn free_name(name: &str, taken: impl Fn(&str) -> bool) -> String {
    if !taken(name) {
        return name.to_string();
    }
    let (stem, ext) = match name.rfind('.') {
        Some(i) if i > 0 => (&name[..i], &name[i..]),
        _ => (name, ""),
    };
    (2..)
        .map(|n| format!("{stem} ({n}){ext}"))
        .find(|candidate| !taken(candidate))
        .expect("an unbounded range always finds a free name")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_taken_name_gets_a_number() {
        let taken = ["Dune.epub", "Dune (2).epub"];
        assert_eq!(
            free_name("Dune.epub", |n| taken.contains(&n)),
            "Dune (3).epub"
        );
        assert_eq!(free_name("Other.pdf", |n| taken.contains(&n)), "Other.pdf");
        assert_eq!(free_name("README", |n| n == "README"), "README (2)");
    }
}
