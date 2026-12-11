//! Walks a watched folder and lists the book files the rules let through.
//! Cheap checks only (names, sizes): reading files waits for the import.

use super::rules::{Matcher, Reason, Rules};
use crate::books::BOOK_FORMATS;
use serde::Serialize;
use std::path::Path;
use std::time::UNIX_EPOCH;

#[derive(Debug, Clone, PartialEq)]
pub struct Found {
    pub path: String,
    pub size: i64,
    /// Modified time, Unix milliseconds.
    pub mtime: i64,
    /// Lower-case extension: epub, pdf or cbz.
    pub format: String,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Skipped {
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

pub fn walk(root: &Path, rules: &Rules) -> Result<Walk, ignore::Error> {
    let mut matcher = Matcher::new(root, rules)?;
    let mut out = Walk::default();
    visit(root, rules, &mut matcher, &mut out);
    out.found.sort_by(|a, b| a.path.cmp(&b.path));
    Ok(out)
}

fn visit(dir: &Path, rules: &Rules, matcher: &mut Matcher, out: &mut Walk) {
    let pushed = match matcher.enter(dir) {
        Ok(p) => p,
        Err(e) => {
            out.warnings.push(format!(
                "{}: bad {}: {e}",
                dir.display(),
                super::rules::IGNORE_FILE
            ));
            false
        }
    };
    let entries = match std::fs::read_dir(dir) {
        Ok(e) => e,
        Err(e) => {
            out.warnings.push(format!("{}: {e}", dir.display()));
            if pushed {
                matcher.leave();
            }
            return;
        }
    };
    let mut entries: Vec<_> = entries.filter_map(|e| e.ok()).collect();
    entries.sort_by_key(|e| e.file_name());
    for entry in entries {
        let path = entry.path();
        // Symlinks and junctions are not followed: they can loop or leave the folder.
        let Ok(kind) = entry.file_type() else {
            continue;
        };
        if kind.is_symlink() {
            continue;
        }
        let is_dir = kind.is_dir();
        if !is_dir && !is_book(&path) {
            continue;
        }
        if let Some(reason) = matcher.excluded(&path, is_dir) {
            out.skipped.push(Skipped {
                path: path.display().to_string(),
                is_dir,
                reason,
            });
            continue;
        }
        if is_dir {
            visit(&path, rules, matcher, out);
            continue;
        }
        match file_entry(&path) {
            Ok(found) if found.format == "pdf" && (found.size as u64) < rules.min_pdf_kb * 1024 => {
                out.skipped.push(Skipped {
                    path: found.path,
                    is_dir: false,
                    reason: Reason::PdfTooSmall {
                        min_kb: rules.min_pdf_kb,
                    },
                });
            }
            Ok(found) => out.found.push(found),
            Err(e) => out.warnings.push(format!("{}: {e}", path.display())),
        }
    }
    if pushed {
        matcher.leave();
    }
}

fn format_of(path: &Path) -> String {
    path.extension()
        .map(|e| e.to_string_lossy().to_lowercase())
        .unwrap_or_default()
}

fn is_book(path: &Path) -> bool {
    BOOK_FORMATS.contains(&format_of(path).as_str())
}

fn file_entry(path: &Path) -> std::io::Result<Found> {
    let meta = std::fs::metadata(path)?;
    let mtime = meta
        .modified()?
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0);
    Ok(Found {
        path: path.display().to_string(),
        size: meta.len() as i64,
        mtime,
        format: format_of(path),
    })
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

        let w = walk(root, &Rules::default()).unwrap();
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
}
