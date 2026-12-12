//! The offline dictionary: Open English WordNet 2026, embedded in the app
//! (DECISIONS.md, "word meaning: ship WordNet in the app"). The first lookup
//! builds a SQLite index in the app data folder; later ones read it.

pub mod commands;
mod index;
mod lookup;
mod morphy;

use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use rusqlite::{Connection, OpenFlags};
use tauri::{App, Manager};

use crate::error::Result;
pub use lookup::Definition;

/// Made by scripts/assets/make-dictionary.ts before every build; the file
/// name carries the table version, so a new format gets a new index.
static TABLE: &[u8] = include_bytes!(concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/dictionary/oewn-2026-v2.tsv.gz"
));
const INDEX_FILE: &str = "dictionary-oewn-2026-v2.sqlite";

#[derive(Clone)]
pub struct Dictionary(Arc<Inner>);

struct Inner {
    path: PathBuf,
    db: Mutex<Option<Connection>>,
}

impl Dictionary {
    pub fn new(path: PathBuf) -> Self {
        Self(Arc::new(Inner {
            path,
            db: Mutex::new(None),
        }))
    }

    /// Blocking: the first call may spend a few seconds building the index.
    pub fn define(&self, selection: &str) -> Result<Option<Definition>> {
        let mut db = self.0.db.lock().expect("dictionary lock");
        if db.is_none() {
            if !self.0.path.exists() {
                let started = std::time::Instant::now();
                index::build(TABLE, &self.0.path)?;
                log::info!("DICTIONARY index built in {:?}", started.elapsed());
            }
            *db = Some(Connection::open_with_flags(
                &self.0.path,
                OpenFlags::SQLITE_OPEN_READ_ONLY,
            )?);
        }
        lookup::define(db.as_ref().expect("opened above"), selection)
    }
}

pub fn setup(app: &mut App) -> std::result::Result<(), Box<dyn std::error::Error>> {
    let dir = app.path().app_data_dir()?;
    std::fs::create_dir_all(&dir)?;
    remove_old_indexes(&dir)?;
    app.manage(Dictionary::new(dir.join(INDEX_FILE)));
    Ok(())
}

/// Indexes built from an older table are about 20 MB each and never read.
fn remove_old_indexes(dir: &Path) -> std::io::Result<()> {
    for entry in std::fs::read_dir(dir)? {
        let name = entry?.file_name();
        let name = name.to_string_lossy();
        if name.starts_with("dictionary-") && name != INDEX_FILE {
            log::info!("DICTIONARY removing old index {name}");
            std::fs::remove_file(dir.join(name.as_ref()))?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The real WordNet table: slow (a few seconds), so run on demand with
    /// `cargo test --release dictionary -- --ignored --nocapture`.
    #[test]
    fn removes_only_old_indexes() {
        let dir = tempfile::tempdir().unwrap();
        for name in ["dictionary-oewn-2026-v1.sqlite", INDEX_FILE, "readmax.db"] {
            std::fs::write(dir.path().join(name), b"x").unwrap();
        }
        remove_old_indexes(dir.path()).unwrap();
        let mut left: Vec<String> = std::fs::read_dir(dir.path())
            .unwrap()
            .map(|e| e.unwrap().file_name().to_string_lossy().into_owned())
            .collect();
        left.sort();
        assert_eq!(left, vec![INDEX_FILE.to_string(), "readmax.db".to_string()]);
    }

    #[test]
    #[ignore]
    fn the_embedded_table_builds_and_answers() {
        let dir = tempfile::tempdir().unwrap();
        let d = Dictionary::new(dir.path().join(INDEX_FILE));
        let started = std::time::Instant::now();
        let first = d.define("running").unwrap().unwrap();
        println!(
            "first lookup, with the index build: {:?}",
            started.elapsed()
        );
        let started = std::time::Instant::now();
        let mice = d.define("mice").unwrap().unwrap();
        println!("second lookup: {:?}", started.elapsed());
        println!(
            "index size: {:.1} MB",
            std::fs::metadata(dir.path().join(INDEX_FILE))
                .unwrap()
                .len() as f64
                / 1e6
        );
        assert_eq!(first.entries[0].lemma, "running");
        assert!(
            first
                .entries
                .iter()
                .any(|e| e.lemma == "run" && e.pos == "verb")
        );
        assert_eq!(mice.entries[0].lemma, "mouse");
        let ran = d.define("ran").unwrap().unwrap();
        assert!(ran.entries.iter().any(|e| e.lemma == "run"));
        let drew = d.define("drew").unwrap().unwrap();
        let kinds: Vec<_> = drew
            .entries
            .iter()
            .map(|e| (e.lemma.as_str(), e.pos))
            .collect();
        assert_eq!(kinds, vec![("draw", "verb")]);
        let missing = d.define("qwzxv").unwrap().unwrap();
        assert!(missing.entries.is_empty());
    }
}
