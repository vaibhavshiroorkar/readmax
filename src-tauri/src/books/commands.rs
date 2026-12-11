//! Book commands. The frontend never passes a file path to read: it gets books
//! from the file dialog or the recent list, and reads them by hash. So scripts in
//! a book cannot ask Rust for arbitrary files.

use super::error::{Error, Result};
use super::hash::partial_md5;
use super::models::{BookEntry, Locator, Position};
use super::store::Store;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, State, ipc::Response};
use tauri_plugin_dialog::DialogExt;

pub type SharedStore = Mutex<Store>;

/// Formats foliate-js opens that M2 supports and tests.
const BOOK_EXTENSIONS: &[&str] = &["epub", "pdf", "cbz"];

fn lock<'a>(store: &'a State<'_, SharedStore>) -> Result<MutexGuard<'a, Store>> {
    store
        .lock()
        .map_err(|_| Error::Internal("book store lock poisoned".into()))
}

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

async fn blocking<T: Send + 'static>(f: impl FnOnce() -> Result<T> + Send + 'static) -> Result<T> {
    tauri::async_runtime::spawn_blocking(f)
        .await
        .map_err(|e| Error::Internal(format!("background task failed: {e}")))?
}

fn register(store: &State<'_, SharedStore>, path: &Path, hash: &str) -> Result<BookEntry> {
    let file_name = path
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_default();
    Ok(lock(store)?.upsert_book(hash, &path.to_string_lossy(), &file_name, now_ms())?)
}

/// Shows the system file dialog. Returns None when the user cancels.
#[tauri::command]
pub async fn pick_book(app: AppHandle, store: State<'_, SharedStore>) -> Result<Option<BookEntry>> {
    let picked = blocking(move || {
        Ok(app
            .dialog()
            .file()
            .add_filter("Books", BOOK_EXTENSIONS)
            .blocking_pick_file())
    })
    .await?;
    let Some(file) = picked else { return Ok(None) };
    let path = file
        .into_path()
        .map_err(|e| Error::Internal(format!("unusable file path: {e}")))?;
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

/// Returns the file's bytes. Fails if the file moved away or its content changed.
#[tauri::command]
pub async fn read_book(hash: String, store: State<'_, SharedStore>) -> Result<Response> {
    let entry = lock(&store)?
        .book(&hash)?
        .ok_or_else(|| Error::UnknownBook(hash.clone()))?;
    let path = PathBuf::from(&entry.path);
    let expected = hash.clone();
    let bytes = blocking(move || {
        if !path.is_file() {
            return Err(Error::Missing(path.display().to_string()));
        }
        if partial_md5(&path)? != expected {
            return Err(Error::Changed(path.display().to_string()));
        }
        Ok(std::fs::read(&path)?)
    })
    .await?;
    lock(&store)?.touch_book(&hash, now_ms())?;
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
