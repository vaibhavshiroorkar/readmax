//! Book commands. The frontend never passes a file path to read: it gets books
//! from the file dialog or the recent list, and reads them by hash. So scripts in
//! a book cannot ask Rust for arbitrary files.

use super::hash::{partial_md5, partial_md5_of};
use super::models::{BookEntry, Locator, Position};
use crate::error::{Error, Result};
use crate::library::source::{self, format_of};
use crate::store::Store;
use std::io::{Read, Seek};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, State, ipc::Response};
use tauri_plugin_dialog::DialogExt;

pub type SharedStore = Mutex<Store>;

pub(crate) fn lock<'a>(store: &'a State<'_, SharedStore>) -> Result<MutexGuard<'a, Store>> {
    store
        .lock()
        .map_err(|_| Error::Internal("book store lock poisoned".into()))
}

pub(crate) fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

pub(crate) async fn blocking<T: Send + 'static>(
    f: impl FnOnce() -> Result<T> + Send + 'static,
) -> Result<T> {
    tauri::async_runtime::spawn_blocking(f)
        .await
        .map_err(|e| Error::Internal(format!("background task failed: {e}")))?
}

/// Size and modified time (ms), which rescans use to skip unchanged files.
/// What the library keeps about a file opened on its own.
#[derive(Debug, PartialEq)]
pub(crate) struct FileInfo {
    pub size: i64,
    pub mtime: i64,
    pub format: String,
}

/// The format comes from the file's name as its provider gives it, since an
/// Android URI may hold no name at all.
pub(crate) fn file_info(path: &Path) -> Result<FileInfo> {
    let entry = source::stat(&path.to_string_lossy())?;
    let format = format_of(&entry.name);
    if !super::BOOK_FORMATS.contains(&format.as_str()) {
        return Err(Error::Internal(format!(
            "ReadMax opens EPUB, PDF and CBZ files, and cannot tell what \"{}\" is",
            entry.name
        )));
    }
    Ok(FileInfo {
        size: entry.size,
        mtime: entry.mtime,
        format,
    })
}

fn register(store: &State<'_, SharedStore>, path: &Path, hash: &str) -> Result<BookEntry> {
    let info = file_info(path)?;
    Ok(lock(store)?.upsert_book(
        hash,
        &path.to_string_lossy(),
        &info.format,
        info.size,
        info.mtime,
        now_ms(),
    )?)
}

/// Shows the system file dialog. Returns None when the user cancels.
#[tauri::command]
pub async fn pick_book(app: AppHandle, store: State<'_, SharedStore>) -> Result<Option<BookEntry>> {
    let picked = blocking(move || {
        Ok(app
            .dialog()
            .file()
            .add_filter("Books", super::BOOK_FORMATS)
            .blocking_pick_file())
    })
    .await?;
    let Some(file) = picked else { return Ok(None) };
    // Android hands back a content:// URL, which `source` opens.
    let path = PathBuf::from(match file {
        tauri_plugin_dialog::FilePath::Path(p) => p.display().to_string(),
        tauri_plugin_dialog::FilePath::Url(u) => u.to_string(),
    });
    let hash = {
        let path = path.clone();
        blocking(move || Ok(partial_md5(&path)?)).await?
    };
    register(&store, &path, &hash).map(Some)
}

/// Debug builds only: opens a path without the dialog, for automated checks.
#[tauri::command]
pub async fn debug_open_path(path: String, store: State<'_, SharedStore>) -> Result<BookEntry> {
    if !cfg!(debug_assertions) {
        return Err(Error::Internal(
            "debug_open_path is disabled in release builds".into(),
        ));
    }
    let path = PathBuf::from(path);
    let hash = {
        let path = path.clone();
        blocking(move || Ok(partial_md5(&path)?)).await?
    };
    register(&store, &path, &hash)
}

#[tauri::command]
pub fn recent_books(limit: u32, store: State<'_, SharedStore>) -> Result<Vec<BookEntry>> {
    Ok(lock(&store)?.recent_books(limit)?)
}

/// Returns the file's bytes from the first present copy whose content still
/// matches. A copy that is gone is flagged missing; one whose content changed
/// is skipped (the next scan files it under its new hash).
#[tauri::command]
pub async fn read_book(hash: String, store: State<'_, SharedStore>) -> Result<Response> {
    let paths = {
        let s = lock(&store)?;
        if s.book(&hash)?.is_none() {
            return Err(Error::UnknownBook(hash));
        }
        s.present_paths(&hash)?
    };
    let expected = hash.clone();
    let (bytes, gone) = blocking(move || {
        let mut gone = Vec::new();
        let mut changed = None;
        for p in paths {
            // Opened once: the hash check and the read see the same file.
            let mut file = match source::open(&p) {
                Ok(f) => f,
                Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
                    gone.push(p);
                    continue;
                }
                Err(e) => return Err(e.into()),
            };
            if partial_md5_of(&mut file)? != expected {
                changed = Some(p);
                continue;
            }
            let mut bytes = Vec::new();
            file.seek(std::io::SeekFrom::Start(0))?;
            file.read_to_end(&mut bytes)?;
            return Ok((Some(bytes), gone));
        }
        match changed {
            Some(p) => Err(Error::Changed(p)),
            None => Ok((None, gone)),
        }
    })
    .await?;
    let s = lock(&store)?;
    for p in &gone {
        s.set_file_missing(p, true)?;
    }
    let Some(bytes) = bytes else {
        return Err(Error::Missing(gone.join(", ")));
    };
    s.touch_book(&hash, now_ms())?;
    Ok(Response::new(bytes))
}

#[tauri::command]
pub fn set_book_meta(
    hash: String,
    title: Option<String>,
    author: Option<String>,
    store: State<'_, SharedStore>,
) -> Result<()> {
    Ok(lock(&store)?.set_book_meta(&hash, title.as_deref(), author.as_deref())?)
}

#[tauri::command]
pub fn get_position(hash: String, store: State<'_, SharedStore>) -> Result<Option<Position>> {
    Ok(lock(&store)?.position(&hash)?)
}

#[tauri::command]
pub fn save_position(hash: String, locator: Locator, store: State<'_, SharedStore>) -> Result<()> {
    Ok(lock(&store)?.save_position(&hash, &locator, now_ms())?)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::library::source::testing;

    #[test]
    fn a_picked_android_file_is_described_by_its_provider() {
        let base = testing::provider().join("picked");
        std::fs::create_dir_all(&base).unwrap();
        std::fs::write(base.join("Dune.epub"), b"hello").unwrap();
        // The Downloads provider's ids carry no file name.
        let uri = testing::alias("msf:42", "picked/Dune.epub");
        let info = file_info(Path::new(&uri)).unwrap();
        assert_eq!((info.size, info.format.as_str()), (5, "epub"));

        std::fs::write(base.join("notes.txt"), b"x").unwrap();
        let uri = testing::alias("msf:43", "picked/notes.txt");
        let err = file_info(Path::new(&uri)).unwrap_err().to_string();
        assert!(err.contains("notes.txt"), "{err}");
    }
}
