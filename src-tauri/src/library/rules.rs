//! Exclude rules. User rules and `.readmaxignore` files both use gitignore
//! syntax, so there is one format to learn: `Android/` skips a folder,
//! `*invoice*` skips matching files, `!keep.pdf` takes a file back.

use ignore::Match;
use ignore::gitignore::{Gitignore, GitignoreBuilder};
use serde::{Deserialize, Serialize};
use std::path::Path;

/// Per-folder rule file, read wherever it appears in a watched folder.
pub const IGNORE_FILE: &str = ".readmaxignore";

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Rules {
    /// Gitignore-style lines applied to every watched folder.
    pub exclude: Vec<String>,
    /// PDFs smaller than this are skipped (receipts, tickets, forms).
    pub min_pdf_kb: u64,
    /// PDFs with fewer pages are skipped. 0 turns the check off.
    pub min_pdf_pages: u32,
}

impl Default for Rules {
    fn default() -> Self {
        Self {
            exclude: [
                ".*",
                "Android/",
                "WhatsApp/",
                "Telegram/",
                "node_modules/",
                "$RECYCLE.BIN/",
                "System Volume Information/",
                "*invoice*",
                "*receipt*",
            ]
            .map(String::from)
            .to_vec(),
            min_pdf_kb: 50,
            min_pdf_pages: 5,
        }
    }
}

/// Why a file or folder was left out. Shown in the import preview.
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Reason {
    /// A line from the user's rules.
    Rule {
        pattern: String,
    },
    /// A line from a `.readmaxignore` file.
    IgnoreFile {
        pattern: String,
        file: String,
    },
    #[serde(rename_all = "camelCase")]
    PdfTooSmall {
        min_kb: u64,
    },
    PdfTooFewPages {
        min: u32,
    },
}

/// The user's rules plus the `.readmaxignore` files found on the way down.
pub struct Matcher {
    rules: Gitignore,
    /// Innermost last. Each matches paths relative to its own folder.
    files: Vec<Gitignore>,
}

impl Matcher {
    pub fn new(root: &Path, rules: &Rules) -> Result<Self, ignore::Error> {
        let mut b = GitignoreBuilder::new(root);
        for line in &rules.exclude {
            b.add_line(None, line)?;
        }
        Ok(Self {
            rules: b.build()?,
            files: Vec::new(),
        })
    }

    /// Reads `dir/.readmaxignore` if there is one. Returns whether it pushed a
    /// matcher, so the walk can pop it when it leaves the folder.
    pub fn enter(&mut self, dir: &Path) -> Result<bool, ignore::Error> {
        let file = dir.join(IGNORE_FILE);
        if !file.is_file() {
            return Ok(false);
        }
        let mut b = GitignoreBuilder::new(dir);
        if let Some(e) = b.add(&file) {
            return Err(e);
        }
        self.files.push(b.build()?);
        Ok(true)
    }

    pub fn leave(&mut self) {
        self.files.pop();
    }

    /// The reason a path is excluded, or None. The innermost ignore file
    /// decides first, so a folder can take back what a global rule dropped.
    pub fn excluded(&self, path: &Path, is_dir: bool) -> Option<Reason> {
        for gi in self.files.iter().rev() {
            match gi.matched(path, is_dir) {
                Match::Ignore(glob) => {
                    return Some(Reason::IgnoreFile {
                        pattern: glob.original().to_owned(),
                        file: glob
                            .from()
                            .map(|p| p.display().to_string())
                            .unwrap_or_default(),
                    });
                }
                Match::Whitelist(_) => return None,
                Match::None => {}
            }
        }
        match self.rules.matched(path, is_dir) {
            Match::Ignore(glob) => Some(Reason::Rule {
                pattern: glob.original().to_owned(),
            }),
            _ => None,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn rule(p: &str) -> Option<Reason> {
        Some(Reason::Rule { pattern: p.into() })
    }

    #[test]
    fn default_rules_skip_junk_folders_and_files() {
        let root = Path::new("C:/phone");
        let m = Matcher::new(root, &Rules::default()).unwrap();
        assert_eq!(m.excluded(&root.join("WhatsApp"), true), rule("WhatsApp/"));
        assert_eq!(
            m.excluded(&root.join("Download/.thumbnails"), true),
            rule(".*")
        );
        assert_eq!(
            m.excluded(&root.join("Download/Amazon invoice 2026.pdf"), false),
            rule("*invoice*")
        );
        assert_eq!(m.excluded(&root.join("Books/Dune.epub"), false), None);
        // A folder rule does not hit a file of the same name.
        assert_eq!(m.excluded(&root.join("Books/WhatsApp"), false), None);
    }

    #[test]
    fn ignore_file_adds_rules_and_can_take_files_back() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        let comics = root.join("Comics");
        fs::create_dir(&comics).unwrap();
        fs::write(comics.join(IGNORE_FILE), "scans/\n!*invoice*\n").unwrap();

        let mut m = Matcher::new(root, &Rules::default()).unwrap();
        assert!(m.enter(&comics).unwrap());
        let Some(Reason::IgnoreFile { pattern, file }) = m.excluded(&comics.join("scans"), true)
        else {
            panic!("scans/ should be excluded by the ignore file");
        };
        assert_eq!(pattern, "scans/");
        assert!(file.ends_with(IGNORE_FILE));
        assert_eq!(m.excluded(&comics.join("invoice-man-01.cbz"), false), None);

        m.leave();
        assert_eq!(
            m.excluded(&root.join("invoice.pdf"), false),
            rule("*invoice*")
        );
    }
}
