//! What the library commands decide, apart from where they run: the apps call
//! this from Tauri commands.

use super::covers::{self, CoverFiles};
use super::rules::{Matcher, Rules};
use crate::error::{Error, Result};
use crate::store::Store;
use std::path::Path;

const RULES_KEY: &str = "rules";
const COVER_LIMIT: usize = 20 * 1024 * 1024;

/// The covers made from books, which can be made again, and the user's own.
pub struct Covers<'a> {
    pub cached: &'a dyn CoverFiles,
    pub custom: &'a dyn CoverFiles,
}

fn custom_key(hash: &str, version: i64) -> String {
    format!("{hash}-{version}")
}

pub fn load_rules(store: &Store) -> Result<Rules> {
    match store.setting(RULES_KEY)? {
        None => Ok(Rules::default()),
        Some(json) => serde_json::from_str(&json)
            .map_err(|e| Error::Internal(format!("saved rules are unreadable: {e}"))),
    }
}

/// Saves new rules. A bad pattern is refused before anything is saved. The
/// next scan looks again at the files that the old rules left out.
pub fn save_rules(s: &Store, rules: &Rules) -> Result<()> {
    Matcher::new(Path::new("/"), rules).map_err(|e| Error::Internal(format!("bad rule: {e}")))?;
    let json = serde_json::to_string(rules).map_err(|e| Error::Internal(e.to_string()))?;
    s.set_setting(RULES_KEY, &json)?;
    s.clear_skipped_files()?;
    Ok(())
}

/// Removes the library entry and its covers. The book's file stays in place.
pub fn delete_book(s: &mut Store, covers: &Covers, hash: &str, now: i64) -> Result<()> {
    let custom = s.book(hash)?.and_then(|book| book.custom_cover_version);
    s.delete_book(hash, now)?;
    remove_covers(covers, hash, custom);
    Ok(())
}

/// A deleted book's cached and custom covers.
pub fn remove_covers(covers: &Covers, hash: &str, custom: Option<i64>) {
    if covers::is_valid_hash(hash) {
        covers.cached.remove(hash);
        if let Some(version) = custom {
            covers.custom.remove(&custom_key(hash, version));
        }
    }
}

/// Deletes a group, with its subgroups or moving them up a level.
pub fn delete_group(s: &mut Store, covers: &Covers, path: &str, subgroups: bool) -> Result<()> {
    covers::remove_pruned(covers.cached, &s.delete_group(path, subgroups)?);
    Ok(())
}

/// The cover to store, made from any common image. It can take a while, so
/// call it with the store unlocked.
pub fn make_cover(bytes: &[u8]) -> Result<Vec<u8>> {
    if bytes.len() > COVER_LIMIT {
        return Err(Error::Internal(
            "Cover image must be 20 MB or smaller".into(),
        ));
    }
    covers::thumbnail(bytes).map_err(|e| Error::Internal(format!("bad cover image: {e}")))
}

/// Stores a cover from `make_cover`, and returns its version.
pub fn store_cover(
    s: &Store,
    covers: &Covers,
    hash: &str,
    jpeg: &[u8],
    custom: bool,
    now: i64,
) -> Result<i64> {
    let book = s
        .book(hash)?
        .ok_or_else(|| Error::UnknownBook(hash.to_owned()))?;
    let version = now.max(
        book.custom_cover_version
            .unwrap_or(book.cover_version)
            .saturating_add(1),
    );
    if custom {
        let key = custom_key(hash, version);
        covers.custom.save(&key, jpeg)?;
        if let Err(error) = s.set_custom_cover(hash, Some(version)) {
            covers.custom.remove(&key);
            return Err(error.into());
        }
        if let Some(old) = book.custom_cover_version {
            covers.custom.remove(&custom_key(hash, old));
        }
    } else {
        covers.cached.save(hash, jpeg)?;
        s.set_cover_version(hash, version)?;
    }
    Ok(version)
}

pub fn reset_custom_cover(s: &Store, covers: &Covers, hash: &str) -> Result<()> {
    let book = s
        .book(hash)?
        .ok_or_else(|| Error::UnknownBook(hash.to_owned()))?;
    s.set_custom_cover(hash, None)?;
    if let Some(version) = book.custom_cover_version
        && covers::is_valid_hash(hash)
    {
        covers.custom.remove(&custom_key(hash, version));
    }
    Ok(())
}

/// How opening a book went. `error` None: it opened.
pub fn note_open(s: &Store, hash: &str, error: Option<&str>, now: i64) -> Result<()> {
    match error {
        Some(message) => s.note_open_failure(hash, message, now)?,
        None => s.clear_open_failure(hash)?,
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::library::covers::{CoverDir, path};
    use std::path::PathBuf;

    const HASH: &str = "d43e595bc343230278262018d2f198cf";

    struct Library {
        dir: tempfile::TempDir,
        store: Store,
    }

    impl Library {
        fn with_a_book() -> Self {
            let dir = tempfile::tempdir().unwrap();
            let store = Store::open(&dir.path().join("t.db")).unwrap();
            store
                .upsert_book(HASH, "C:/b/Dune.epub", "epub", 1, 1, 1)
                .unwrap();
            Self { dir, store }
        }

        fn cached(&self) -> PathBuf {
            self.dir.path().join("covers")
        }

        fn custom(&self) -> PathBuf {
            self.dir.path().join("custom")
        }

        fn custom_files(&self) -> Vec<String> {
            let Ok(files) = std::fs::read_dir(self.custom()) else {
                return Vec::new();
            };
            files
                .map(|f| f.unwrap().file_name().into_string().unwrap())
                .collect()
        }
    }

    fn with_covers<T>(cached: PathBuf, custom: PathBuf, f: impl FnOnce(&Covers) -> T) -> T {
        f(&Covers {
            cached: &CoverDir(&cached),
            custom: &CoverDir(&custom),
        })
    }

    #[test]
    fn a_failed_custom_cover_leaves_no_file() {
        let lib = Library::with_a_book();
        rusqlite::Connection::open(lib.dir.path().join("t.db"))
            .unwrap()
            .execute_batch(
                "CREATE TRIGGER refuse BEFORE UPDATE ON books
                 BEGIN SELECT RAISE(ABORT, 'refused'); END",
            )
            .unwrap();
        let out = with_covers(lib.cached(), lib.custom(), |c| {
            store_cover(&lib.store, c, HASH, b"jpeg", true, 5)
        });
        assert!(out.unwrap_err().to_string().contains("refused"));
        assert!(lib.custom().is_dir(), "the cover was never saved");
        assert_eq!(lib.custom_files(), [""; 0]);
    }

    #[test]
    fn a_new_custom_cover_replaces_the_old_file() {
        let lib = Library::with_a_book();
        with_covers(lib.cached(), lib.custom(), |c| {
            assert_eq!(
                store_cover(&lib.store, c, HASH, b"one", true, 5).unwrap(),
                5
            );
            // The same moment still gives a new version, so the page reloads it.
            assert_eq!(
                store_cover(&lib.store, c, HASH, b"two", true, 5).unwrap(),
                6
            );
            assert_eq!(lib.custom_files(), [format!("{HASH}-6.jpg")]);
            reset_custom_cover(&lib.store, c, HASH).unwrap();
        });
        assert_eq!(lib.custom_files(), [""; 0]);
        let book = lib.store.book(HASH).unwrap().unwrap();
        assert_eq!(book.custom_cover_version, None);
    }

    #[test]
    fn a_bad_rule_is_refused_before_anything_is_saved() {
        let lib = Library::with_a_book();
        let good = Rules::default();
        save_rules(&lib.store, &good).unwrap();
        let bad = Rules {
            exclude: vec!["[z-a]".into()],
            ..Rules::default()
        };
        let error = save_rules(&lib.store, &bad).unwrap_err().to_string();
        assert!(error.starts_with("bad rule: "), "{error}");
        assert_eq!(load_rules(&lib.store).unwrap(), good);
    }

    #[test]
    fn deleting_a_book_removes_both_covers() {
        let mut lib = Library::with_a_book();
        let (cached, custom) = (lib.cached(), lib.custom());
        with_covers(cached.clone(), custom, |c| {
            store_cover(&lib.store, c, HASH, b"own", false, 5).unwrap();
            store_cover(&lib.store, c, HASH, b"custom", true, 6).unwrap();
            assert!(path(&cached, HASH).is_file());
            delete_book(&mut lib.store, c, HASH, 7).unwrap();
        });
        assert!(!path(&cached, HASH).exists());
        assert_eq!(lib.custom_files(), [""; 0]);
        assert!(lib.store.book(HASH).unwrap().is_none());
    }

    #[test]
    fn a_cover_over_20_mb_is_refused_unread() {
        let error = make_cover(&vec![0; COVER_LIMIT + 1]).unwrap_err();
        assert_eq!(error.to_string(), "Cover image must be 20 MB or smaller");
    }
}
