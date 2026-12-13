//! The server's view of the real library: the picked folders and the
//! paired tokens, both in the settings table.

use super::feed;
use super::server::Library;
use crate::books::commands::SharedStore;
use crate::store::Store;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

pub const FOLDERS: &str = "share.folders";
pub const TOKENS: &str = "share.tokens";

/// A JSON list from the settings table; a broken one reads as empty, logged.
pub fn list<T: serde::de::DeserializeOwned>(store: &Store, key: &str) -> rusqlite::Result<Vec<T>> {
    let Some(text) = store.setting(key)? else {
        return Ok(vec![]);
    };
    Ok(serde_json::from_str(&text).unwrap_or_else(|e| {
        log::warn!("SHARE setting {key} unreadable, treated as empty: {e}");
        vec![]
    }))
}

pub fn set_list<T: serde::Serialize>(
    store: &Store,
    key: &str,
    items: &[T],
) -> rusqlite::Result<()> {
    store.set_setting(key, &serde_json::to_string(items).expect("lists serialize"))
}

/// Tokens are kept only as hashes, so a copied database pairs nobody.
fn token_hash(token: &str) -> String {
    super::cert::fingerprint(token.as_bytes())
}

pub struct StoreLibrary(pub AppHandle);

impl StoreLibrary {
    fn with<T>(&self, f: impl FnOnce(&Store) -> rusqlite::Result<T>, fallback: T) -> T {
        let state = self.0.state::<SharedStore>();
        let Ok(store) = state.lock() else {
            log::error!("SHARE book store lock poisoned");
            return fallback;
        };
        f(&store).unwrap_or_else(|e| {
            log::error!("SHARE store query failed: {e}");
            fallback
        })
    }
}

fn name_of(path: &str) -> String {
    path.trim_end_matches(['/', '\\'])
        .rsplit(['/', '\\'])
        .next()
        .unwrap_or(path)
        .to_string()
}

impl Library for StoreLibrary {
    fn folders(&self) -> Vec<feed::Folder> {
        self.with(
            |s| {
                let shared: Vec<i64> = list(s, FOLDERS)?;
                Ok(s.folders()?
                    .into_iter()
                    .filter(|f| shared.contains(&f.id))
                    .map(|f| feed::Folder {
                        id: f.id,
                        name: name_of(&f.path),
                    })
                    .collect())
            },
            vec![],
        )
    }

    fn books(&self, folder: i64) -> Option<(String, Vec<feed::Book>)> {
        self.with(
            |s| {
                if !list::<i64>(s, FOLDERS)?.contains(&folder) {
                    return Ok(None);
                }
                let Some(f) = s.folder(folder)? else {
                    return Ok(None);
                };
                Ok(Some((name_of(&f.path), s.shared_books(folder)?)))
            },
            None,
        )
    }

    fn file(&self, hash: &str) -> Option<PathBuf> {
        self.with(
            |s| {
                Ok(s.shared_file(hash, &list::<i64>(s, FOLDERS)?)?
                    .map(PathBuf::from))
            },
            None,
        )
    }

    fn knows_token(&self, token: &str) -> bool {
        let hash = token_hash(token);
        self.with(|s| Ok(list::<String>(s, TOKENS)?.contains(&hash)), false)
    }

    fn add_token(&self, token: &str) {
        let hash = token_hash(token);
        self.with(
            |s| {
                let mut all: Vec<String> = list(s, TOKENS)?;
                all.push(hash);
                set_list(s, TOKENS, &all)
            },
            (),
        )
    }
}
