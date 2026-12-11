//! Font files the user adds for reading, such as a Bookerly they own.
//!
//! Each file is copied into the app's `fonts` folder, named by a hash of its
//! content, so the font keeps working after the original moves, and adding
//! the same file twice keeps one copy. Nothing else is stored: the list is the
//! folder, and each file's family, weight and style come from its own tables.

pub mod commands;

use md5::{Digest, Md5};
use serde::Serialize;
use std::path::Path;
use thiserror::Error;

/// Larger than any Latin font; a full CJK font is about 20 MB.
pub const MAX_FONT_BYTES: usize = 40 * 1024 * 1024;

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UserFont {
    /// Content hash; also the file's name in the fonts folder.
    pub id: String,
    pub family: String,
    /// CSS weight, 100 to 900.
    pub weight: u16,
    pub italic: bool,
}

#[derive(Debug, Error)]
pub enum FontError {
    #[error("this file is not a font Readmax can use: {0}")]
    NotAFont(String),
    #[error("the font file is over the 40 MB limit")]
    TooLarge,
    #[error("no added font with id {0}")]
    Unknown(String),
    #[error("font file error: {0}")]
    Io(#[from] std::io::Error),
}

pub type FontResult<T> = std::result::Result<T, FontError>;

/// File formats the reader takes, by their first four bytes. WOFF and WOFF2
/// are web formats; people who own a font have it as TTF or OTF.
fn extension(bytes: &[u8]) -> FontResult<&'static str> {
    match bytes.get(..4) {
        Some([0, 1, 0, 0]) | Some(b"true") => Ok("ttf"),
        Some(b"OTTO") => Ok("otf"),
        Some(b"ttcf") => Err(FontError::NotAFont(
            "font collections (.ttc) are not supported; use a single .ttf or .otf".into(),
        )),
        Some(b"wOFF") | Some(b"wOF2") => Err(FontError::NotAFont(
            "web fonts (.woff, .woff2) are not supported; use a .ttf or .otf".into(),
        )),
        _ => Err(FontError::NotAFont("unknown file type".into())),
    }
}

/// The family name a reader would recognise: the typographic family when the
/// font has one ("Bookerly", not "Bookerly Bold"), else the legacy family.
fn family_name(face: &ttf_parser::Face) -> Option<String> {
    use ttf_parser::name_id::{FAMILY, TYPOGRAPHIC_FAMILY};
    [TYPOGRAPHIC_FAMILY, FAMILY].into_iter().find_map(|id| {
        face.names()
            .into_iter()
            .filter(|n| n.name_id == id)
            .find_map(|n| n.to_string())
            .map(|s| s.trim().to_owned())
            .filter(|s| !s.is_empty())
    })
}

/// Family, weight and style of a font file, or why it cannot be used.
pub fn describe(bytes: &[u8]) -> FontResult<(String, u16, bool, &'static str)> {
    if bytes.len() > MAX_FONT_BYTES {
        return Err(FontError::TooLarge);
    }
    let ext = extension(bytes)?;
    let face = ttf_parser::Face::parse(bytes, 0)
        .map_err(|e| FontError::NotAFont(format!("the font tables are damaged ({e})")))?;
    let family = family_name(&face)
        .ok_or_else(|| FontError::NotAFont("the font has no family name".into()))?;
    Ok((family, face.weight().to_number(), face.is_italic(), ext))
}

fn content_id(bytes: &[u8]) -> String {
    let digest = Md5::digest(bytes);
    digest.iter().take(8).map(|b| format!("{b:02x}")).collect()
}

/// Ids are hex we made, so a request can never name a path outside `dir`.
fn valid_id(id: &str) -> bool {
    id.len() == 16 && id.bytes().all(|b| b.is_ascii_hexdigit())
}

/// Checks the font and copies it into `dir`.
pub fn add(dir: &Path, bytes: &[u8]) -> FontResult<UserFont> {
    let (family, weight, italic, ext) = describe(bytes)?;
    let id = content_id(bytes);
    std::fs::create_dir_all(dir)?;
    std::fs::write(dir.join(format!("{id}.{ext}")), bytes)?;
    Ok(UserFont {
        id,
        family,
        weight,
        italic,
    })
}

fn file_of(dir: &Path, id: &str) -> FontResult<std::path::PathBuf> {
    if valid_id(id) {
        for ext in ["ttf", "otf"] {
            let path = dir.join(format!("{id}.{ext}"));
            if path.is_file() {
                return Ok(path);
            }
        }
    }
    Err(FontError::Unknown(id.to_owned()))
}

/// Every added font, sorted by family, then weight, then upright first.
/// A file that no longer parses is logged and left out, not fatal: one bad
/// file must not hide the others.
pub fn list(dir: &Path) -> FontResult<Vec<UserFont>> {
    let entries = match std::fs::read_dir(dir) {
        Ok(entries) => entries,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(e) => return Err(e.into()),
    };
    let mut fonts = Vec::new();
    for entry in entries {
        let path = entry?.path();
        let Some(id) = path.file_stem().and_then(|s| s.to_str()) else {
            continue;
        };
        if !valid_id(id) {
            continue;
        }
        match describe(&std::fs::read(&path)?) {
            Ok((family, weight, italic, _)) => fonts.push(UserFont {
                id: id.to_owned(),
                family,
                weight,
                italic,
            }),
            Err(e) => log::warn!("FONTS skipping {}: {e}", path.display()),
        }
    }
    fonts.sort_by(|a, b| {
        (a.family.to_lowercase(), a.weight, a.italic).cmp(&(
            b.family.to_lowercase(),
            b.weight,
            b.italic,
        ))
    });
    Ok(fonts)
}

pub fn read(dir: &Path, id: &str) -> FontResult<Vec<u8>> {
    Ok(std::fs::read(file_of(dir, id)?)?)
}

pub fn remove(dir: &Path, id: &str) -> FontResult<()> {
    Ok(std::fs::remove_file(file_of(dir, id)?)?)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    /// Liberation Sans (SIL OFL), which the foliate-js submodule carries for
    /// PDF.js.
    fn liberation(style: &str) -> Vec<u8> {
        let path = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join(format!(
            "../vendor/foliate-js/vendor/pdfjs/standard_fonts/LiberationSans-{style}.ttf"
        ));
        std::fs::read(&path).unwrap_or_else(|e| panic!("{}: {e}", path.display()))
    }

    fn temp_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("readmax-fonts-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        dir
    }

    #[test]
    fn describes_family_weight_and_style() {
        let (family, weight, italic, ext) = describe(&liberation("Regular")).unwrap();
        assert_eq!(
            (family.as_str(), weight, italic, ext),
            ("Liberation Sans", 400, false, "ttf")
        );
        let (family, weight, italic, _) = describe(&liberation("BoldItalic")).unwrap();
        assert_eq!(
            (family.as_str(), weight, italic),
            ("Liberation Sans", 700, true)
        );
    }

    #[test]
    fn refuses_files_that_are_not_fonts() {
        assert!(matches!(
            describe(b"PK\x03\x04 a zip"),
            Err(FontError::NotAFont(_))
        ));
        assert!(
            matches!(describe(b"wOF2...."), Err(FontError::NotAFont(m)) if m.contains("woff2"))
        );
        // Right magic, broken tables.
        assert!(matches!(
            describe(b"\x00\x01\x00\x00garbage"),
            Err(FontError::NotAFont(_))
        ));
    }

    #[test]
    fn adds_lists_reads_and_removes() {
        let dir = temp_dir("roundtrip");
        let bold = add(&dir, &liberation("Bold")).unwrap();
        let regular = add(&dir, &liberation("Regular")).unwrap();
        // The same file again keeps one copy.
        assert_eq!(add(&dir, &liberation("Regular")).unwrap(), regular);
        assert_eq!(list(&dir).unwrap(), vec![regular.clone(), bold.clone()]);
        assert_eq!(read(&dir, &bold.id).unwrap(), liberation("Bold"));
        remove(&dir, &bold.id).unwrap();
        assert_eq!(list(&dir).unwrap(), vec![regular]);
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn an_empty_or_missing_folder_lists_nothing() {
        assert_eq!(list(&temp_dir("missing")).unwrap(), Vec::new());
    }

    #[test]
    fn ids_cannot_name_other_files() {
        let dir = temp_dir("ids");
        std::fs::create_dir_all(&dir).unwrap();
        for id in ["../readmax.db", "..\\x", "", "0123456789abcdeg"] {
            assert!(matches!(read(&dir, id), Err(FontError::Unknown(_))), "{id}");
            assert!(
                matches!(remove(&dir, id), Err(FontError::Unknown(_))),
                "{id}"
            );
        }
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn a_damaged_file_in_the_folder_does_not_hide_the_rest() {
        let dir = temp_dir("damaged");
        let good = add(&dir, &liberation("Italic")).unwrap();
        std::fs::write(dir.join("00000000deadbeef.ttf"), b"\x00\x01\x00\x00broken").unwrap();
        assert_eq!(list(&dir).unwrap(), vec![good]);
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
