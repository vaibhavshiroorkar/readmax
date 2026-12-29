//! Walks a watched folder and lists the book files the rules let through.
//! Cheap checks only (names, sizes): reading files waits for the import.
//! Folders are listed through `source`, so the same walk serves desktop
//! paths and Android `content://` trees.

use super::rules::{IGNORE_FILE, Matcher, Reason, Rules};
use super::source::{self, Entry};
use crate::books::BOOK_FORMATS;
use serde::Serialize;
use std::io::Read;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, PartialEq)]
pub struct Found {
    /// The file's id: a path on desktop, a document URI on Android.
    pub path: String,
    /// The path it stands for, for series guesses and messages.
    pub logical: PathBuf,
    pub size: i64,
    /// Modified time, Unix milliseconds.
    pub mtime: i64,
    /// Lower-case extension: epub, pdf or cbz.
    pub format: String,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Skipped {
    /// The logical path.
    pub path: String,
    pub is_dir: bool,
    pub reason: Reason,
}

#[derive(Debug, Default)]
pub struct Walk {
    pub found: Vec<Found>,
    pub skipped: Vec<Skipped>,
    /// Folders or files that could not be read. The walk goes on without them.
    pub warnings: Vec<String>,
}

pub fn walk(root: &str, rules: &Rules) -> Result<Walk, ignore::Error> {
    let logical = source::logical(root);
    let mut matcher = Matcher::new(&logical, rules)?;
    let mut out = Walk::default();
    visit(root, &logical, rules, &mut matcher, &mut out);
    out.found.sort_by(|a, b| a.logical.cmp(&b.logical));
    Ok(out)
}

fn visit(dir: &str, logical: &Path, rules: &Rules, matcher: &mut Matcher, out: &mut Walk) {
    let listing = match source::list(dir) {
        Ok(l) => l,
        Err(e) => {
            out.warnings.push(format!("{}: {e}", logical.display()));
            return;
        }
    };
    out.warnings.extend(listing.errors);
    let mut entries = listing.entries;
    entries.sort_by(|a, b| a.name.cmp(&b.name));

    let pushed = match entries.iter().find(|e| !e.is_dir && e.name == IGNORE_FILE) {
        None => false,
        Some(file) => match read_text(&file.id) {
            Ok(text) => match matcher.enter(logical, &text) {
                Ok(()) => true,
                Err(e) => {
                    out.warnings
                        .push(format!("{}: bad {IGNORE_FILE}: {e}", logical.display()));
                    false
                }
            },
            Err(e) => {
                out.warnings.push(format!(
                    "{}: cannot read {IGNORE_FILE}: {e}",
                    logical.display()
                ));
                false
            }
        },
    };
    for entry in entries {
        visit_entry(entry, logical, rules, matcher, out);
    }
    if pushed {
        matcher.leave();
    }
}

fn visit_entry(entry: Entry, parent: &Path, rules: &Rules, matcher: &mut Matcher, out: &mut Walk) {
    let path = parent.join(&entry.name);
    let format = source::format_of(&entry.name);
    if !entry.is_dir && !BOOK_FORMATS.contains(&format.as_str()) {
        return;
    }
    if let Some(reason) = matcher.excluded(&path, entry.is_dir) {
        out.skipped.push(Skipped {
            path: path.display().to_string(),
            is_dir: entry.is_dir,
            reason,
        });
        return;
    }
    if entry.is_dir {
        visit(&entry.id, &path, rules, matcher, out);
    } else if format == "pdf" && (entry.size as u64) < rules.min_pdf_kb * 1024 {
        out.skipped.push(Skipped {
            path: path.display().to_string(),
            is_dir: false,
            reason: Reason::PdfTooSmall {
                min_kb: rules.min_pdf_kb,
            },
        });
    } else {
        out.found.push(Found {
            path: entry.id,
            logical: path,
            size: entry.size,
            mtime: entry.mtime,
            format,
        });
    }
}

fn read_text(id: &str) -> std::io::Result<String> {
    let mut text = String::new();
    source::open(id)?.read_to_string(&mut text)?;
    Ok(text)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::library::rules::IGNORE_FILE;
    use std::fs;

    fn write(root: &Path, rel: &str, bytes: usize) {
        let p = root.join(rel);
        fs::create_dir_all(p.parent().unwrap()).unwrap();
        fs::write(p, vec![b'x'; bytes]).unwrap();
    }

    fn names(paths: impl IntoIterator<Item = String>, root: &Path) -> Vec<String> {
        paths
            .into_iter()
            .map(|p| {
                Path::new(&p)
                    .strip_prefix(root)
                    .unwrap()
                    .to_string_lossy()
                    .replace('\\', "/")
            })
            .collect()
    }

    #[test]
    fn walks_a_messy_folder() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        write(root, "Books/Dune.EPUB", 10);
        write(root, "Books/notes.txt", 10);
        write(root, "Comics/Saga/Saga 01.cbz", 10);
        write(root, "Comics/Saga/scans/raw.cbz", 10);
        write(root, "Comics/.readmaxignore", 0);
        fs::write(root.join("Comics").join(IGNORE_FILE), "scans/\n").unwrap();
        write(root, "WhatsApp/Media/doc.pdf", 200 * 1024);
        write(root, "Download/ticket.pdf", 3 * 1024);
        write(root, "Download/Big Book.pdf", 200 * 1024);
        write(root, "Download/my invoice.pdf", 200 * 1024);

        let w = walk(root.to_str().unwrap(), &Rules::default()).unwrap();
        assert_eq!(
            names(w.found.iter().map(|f| f.path.clone()), root),
            [
                "Books/Dune.EPUB",
                "Comics/Saga/Saga 01.cbz",
                "Download/Big Book.pdf"
            ]
        );
        assert_eq!(w.found[0].format, "epub");
        assert_eq!(
            names(w.skipped.iter().map(|s| s.path.clone()), root),
            [
                "Comics/Saga/scans",
                "Download/my invoice.pdf",
                "Download/ticket.pdf",
                "WhatsApp"
            ]
        );
        assert_eq!(w.skipped[2].reason, Reason::PdfTooSmall { min_kb: 50 });
        assert!(w.skipped[3].is_dir);
        assert!(w.warnings.is_empty());
    }

    #[test]
    fn finds_kindle_and_fictionbook_files() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        for name in [
            "a.mobi",
            "b.AZW3",
            "c.azw",
            "d.fb2",
            "e.fbz",
            "f.kfx",
            "g.fb2.zip",
        ] {
            write(root, name, 10);
        }
        let w = walk(root.to_str().unwrap(), &Rules::default()).unwrap();
        let formats: Vec<_> = w.found.iter().map(|f| f.format.as_str()).collect();
        assert_eq!(formats, ["mobi", "azw3", "azw", "fb2", "fbz"]);
    }

    #[test]
    fn walks_an_android_tree_with_its_ignore_file() {
        let base = source::testing::provider().join("walk-test");
        write(&base, "Comics/Saga 01.cbz", 10);
        write(&base, "Comics/scans/raw.cbz", 10);
        fs::write(base.join("Comics").join(IGNORE_FILE), "scans/\n").unwrap();

        let w = walk(&source::testing::tree_uri("walk-test"), &Rules::default()).unwrap();
        let comics = Path::new("primary:walk-test").join("Comics");
        assert_eq!(w.found.len(), 1, "{w:?}");
        assert!(w.found[0].path.starts_with("content://"));
        assert_eq!(w.found[0].logical, comics.join("Saga 01.cbz"));
        assert_eq!(Path::new(&w.skipped[0].path), comics.join("scans"));
        assert!(matches!(w.skipped[0].reason, Reason::IgnoreFile { .. }));
        assert!(w.warnings.is_empty(), "{:?}", w.warnings);
    }
}
