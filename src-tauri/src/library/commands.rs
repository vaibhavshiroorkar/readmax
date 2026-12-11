//! Library commands. As with books, the page never passes a path: the folder
//! dialog runs here, the picked path waits here until the user confirms, and
//! everything after that uses folder ids and book hashes.

use super::LibraryState;
use super::covers;
use super::models::{FileEntry, Folder, Shelf};
use super::rules::{Matcher, Rules};
use super::scan::{self, Preview};
use super::source;
use super::worker::{Job, RULES_KEY, load_rules};
use crate::books::commands::{SharedStore, blocking, lock, now_ms};
use crate::books::models::BookEntry;
use crate::error::{Error, Result};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use tauri::ipc::{InvokeBody, Request};
use tauri::{AppHandle, Manager, State};
#[cfg(desktop)]
use tauri_plugin_dialog::DialogExt;

/// True when one folder contains the other. Their files would belong to two
/// folders at once, so ReadMax refuses the second one. Android trees compare
/// by their document ids, which are paths like `primary:Books`.
pub fn overlaps(a: &str, b: &str) -> bool {
    let norm = |p: &str| PathBuf::from(source::logical(p).to_string_lossy().to_lowercase());
    let (a, b) = (norm(a), norm(b));
    a.starts_with(&b) || b.starts_with(&a)
}

fn rewatch(app: &AppHandle) -> Result<()> {
    let folders = lock(&app.state::<SharedStore>())?.folders()?;
    let lib = app.state::<LibraryState>();
    lib.watch(&folders);
    Ok(())
}

#[tauri::command]
pub fn library_books(store: State<'_, SharedStore>) -> Result<Vec<BookEntry>> {
    Ok(lock(&store)?.all_books()?)
}

#[tauri::command]
pub fn library_folders(store: State<'_, SharedStore>) -> Result<Vec<Folder>> {
    Ok(lock(&store)?.folders()?)
}

/// Shows the folder dialog and previews what importing it would do. The path
/// is kept until `add_picked_folder` or the next pick. None: cancelled.
#[cfg(desktop)]
#[tauri::command]
pub async fn pick_library_folder(
    app: AppHandle,
    store: State<'_, SharedStore>,
    lib: State<'_, LibraryState>,
) -> Result<Option<Preview>> {
    let dialog_app = app.clone();
    let picked = blocking(move || Ok(dialog_app.dialog().file().blocking_pick_folder())).await?;
    let Some(picked) = picked else {
        return Ok(None);
    };
    let path = picked
        .into_path()
        .map_err(|e| Error::Internal(format!("unusable folder path: {e}")))?;
    prepare_pick(path.display().to_string(), &store, &lib)
        .await
        .map(Some)
}

/// Android: the system folder picker (Storage Access Framework). The Kotlin
/// side keeps read access to the picked tree across restarts.
#[cfg(mobile)]
#[tauri::command]
pub async fn pick_library_folder(
    app: AppHandle,
    store: State<'_, SharedStore>,
    lib: State<'_, LibraryState>,
) -> Result<Option<Preview>> {
    use tauri_plugin_library::LibraryExt;
    let picked = blocking(move || {
        app.library()
            .pick_folder()
            .map_err(|e| Error::Internal(format!("folder picker: {e}")))
    })
    .await?;
    let Some(uri) = picked.uri else {
        return Ok(None);
    };
    prepare_pick(uri, &store, &lib).await.map(Some)
}

/// Checks a chosen folder against the library, previews it, and holds it for
/// `add_picked_folder`.
async fn prepare_pick(
    path: String,
    store: &State<'_, SharedStore>,
    lib: &State<'_, LibraryState>,
) -> Result<Preview> {
    let (rules, existing) = {
        let s = lock(store)?;
        (load_rules(&s)?, s.folders()?)
    };
    if let Some(f) = existing.iter().find(|f| overlaps(&path, &f.path)) {
        return Err(Error::Internal(format!(
            "{} overlaps a library folder you already have: {}",
            source::logical(&path).display(),
            source::logical(&f.path).display()
        )));
    }
    let walk_path = path.clone();
    let preview = blocking(move || scan::preview(&walk_path, &rules, &HashMap::new())).await?;
    *lib.picked
        .lock()
        .map_err(|_| Error::Internal("picked folder lock poisoned".into()))? = Some(path);
    Ok(preview)
}

/// Adds the folder the user just previewed and starts its import.
#[tauri::command]
pub fn add_picked_folder(
    app: AppHandle,
    store: State<'_, SharedStore>,
    lib: State<'_, LibraryState>,
) -> Result<Folder> {
    let path = lib
        .picked
        .lock()
        .map_err(|_| Error::Internal("picked folder lock poisoned".into()))?
        .take()
        .ok_or_else(|| Error::Internal("no folder was picked".into()))?;
    let folder = lock(&store)?.add_folder(&path, now_ms())?;
    lib.worker.queue(Job::Folder(folder.id))?;
    rewatch(&app)?;
    Ok(folder)
}

/// Debug builds only: stands in for the folder dialog, so automated checks
/// drive the same preview and import flow the user sees.
#[tauri::command]
pub async fn debug_pick_folder(
    path: String,
    store: State<'_, SharedStore>,
    lib: State<'_, LibraryState>,
) -> Result<Preview> {
    if !cfg!(debug_assertions) {
        return Err(Error::Internal(
            "debug_pick_folder is disabled in release builds".into(),
        ));
    }
    prepare_pick(path, &store, &lib).await
}

/// What a rescan of a library folder would do under the current rules.
#[tauri::command]
pub async fn preview_folder(id: i64, store: State<'_, SharedStore>) -> Result<Preview> {
    let (folder, rules, known) = {
        let s = lock(&store)?;
        let folder = s
            .folder(id)?
            .ok_or_else(|| Error::Internal(format!("no library folder {id}")))?;
        (folder.clone(), load_rules(&s)?, s.folder_files(id)?)
    };
    blocking(move || scan::preview(&folder.path, &rules, &known)).await
}

#[tauri::command]
pub fn rescan_folder(id: Option<i64>, lib: State<'_, LibraryState>) -> Result<()> {
    lib.worker.queue(id.map_or(Job::All, Job::Folder))
}

#[tauri::command]
pub fn remove_folder(id: i64, app: AppHandle, store: State<'_, SharedStore>) -> Result<()> {
    let path = {
        let s = lock(&store)?;
        let path = s.folder(id)?.map(|f| f.path);
        s.remove_folder(id)?;
        path
    };
    if let Some(uri) = path.filter(|p| source::is_content(p)) {
        release_grant(&app, &uri);
    }
    rewatch(&app)
}

/// Gives back read access to a removed Android folder. The folder is already
/// gone from the library, so a failure here is logged, not returned.
fn release_grant(app: &AppHandle, uri: &str) {
    #[cfg(mobile)]
    {
        use tauri_plugin_library::LibraryExt;
        if let Err(e) = app.library().release_folder(uri) {
            log::error!("could not release access to {uri}: {e}");
        }
    }
    #[cfg(not(mobile))]
    {
        let _ = app;
        log::warn!("{uri}: an Android folder in a desktop library, nothing to release");
    }
}

#[tauri::command]
pub fn get_rules(store: State<'_, SharedStore>) -> Result<Rules> {
    let s = lock(&store)?;
    load_rules(&s)
}

/// Saves new rules and rescans everything under them. A bad pattern is
/// refused before anything is saved.
#[tauri::command]
pub fn set_rules(
    rules: Rules,
    store: State<'_, SharedStore>,
    lib: State<'_, LibraryState>,
) -> Result<()> {
    Matcher::new(Path::new("/"), &rules).map_err(|e| Error::Internal(format!("bad rule: {e}")))?;
    let json = serde_json::to_string(&rules).map_err(|e| Error::Internal(e.to_string()))?;
    {
        let s = lock(&store)?;
        s.set_setting(RULES_KEY, &json)?;
        s.clear_skipped_files()?;
    }
    lib.worker.queue(Job::All)
}

#[tauri::command]
pub fn default_rules() -> Rules {
    Rules::default()
}

#[tauri::command]
pub fn book_files(hash: String, store: State<'_, SharedStore>) -> Result<Vec<FileEntry>> {
    Ok(lock(&store)?.files_of(&hash)?)
}

/// Removes a book whose files are all gone, with its position, shelves and tags.
#[tauri::command]
pub fn forget_book(hash: String, store: State<'_, SharedStore>) -> Result<()> {
    if lock(&store)?.forget_book(&hash)? {
        Ok(())
    } else {
        Err(Error::Internal(
            "this book still has a file on disk; remove the file or its folder first".into(),
        ))
    }
}

#[tauri::command]
pub fn set_series(
    hash: String,
    series: Option<String>,
    index: Option<f64>,
    store: State<'_, SharedStore>,
) -> Result<()> {
    let series = series.as_deref().map(str::trim).filter(|s| !s.is_empty());
    Ok(lock(&store)?.set_series(&hash, series, index)?)
}

#[tauri::command]
pub fn set_tags(hash: String, tags: Vec<String>, store: State<'_, SharedStore>) -> Result<()> {
    Ok(lock(&store)?.set_tags(&hash, &tags)?)
}

#[tauri::command]
pub fn list_shelves(store: State<'_, SharedStore>) -> Result<Vec<Shelf>> {
    Ok(lock(&store)?.shelves()?)
}

fn shelf_name(name: &str) -> Result<&str> {
    let name = name.trim();
    if name.is_empty() {
        return Err(Error::Internal("a shelf needs a name".into()));
    }
    Ok(name)
}

#[tauri::command]
pub fn create_shelf(name: String, store: State<'_, SharedStore>) -> Result<Shelf> {
    Ok(lock(&store)?.create_shelf(shelf_name(&name)?, now_ms())?)
}

#[tauri::command]
pub fn rename_shelf(id: i64, name: String, store: State<'_, SharedStore>) -> Result<()> {
    Ok(lock(&store)?.rename_shelf(id, shelf_name(&name)?)?)
}

#[tauri::command]
pub fn delete_shelf(id: i64, store: State<'_, SharedStore>) -> Result<()> {
    Ok(lock(&store)?.delete_shelf(id)?)
}

#[tauri::command]
pub fn set_on_shelf(
    shelf_id: i64,
    hash: String,
    on: bool,
    store: State<'_, SharedStore>,
) -> Result<()> {
    Ok(lock(&store)?.set_on_shelf(shelf_id, &hash, on)?)
}

/// The folder covers are cached in; the page builds asset URLs from it.
#[tauri::command]
pub fn covers_dir(lib: State<'_, LibraryState>) -> String {
    lib.covers_dir.display().to_string()
}

#[tauri::command]
pub fn pdfs_without_cover(store: State<'_, SharedStore>) -> Result<Vec<String>> {
    Ok(lock(&store)?.pdfs_without_cover()?)
}

/// Stores a cover the page rendered (PDF first pages). The image bytes are the
/// raw request body; the hash comes in a header.
/// The image the page sent. Desktop IPC carries it raw. Android's IPC goes
/// through `postMessage`, which turns a `Uint8Array` into a JSON array of
/// numbers (tauri 2.13, scripts/process-ipc-message-fn.js).
fn image_bytes(body: &InvokeBody) -> Result<Vec<u8>> {
    match body {
        InvokeBody::Raw(bytes) => Ok(bytes.clone()),
        InvokeBody::Json(serde_json::Value::Array(items)) => items
            .iter()
            .map(|v| {
                v.as_u64()
                    .and_then(|n| u8::try_from(n).ok())
                    .ok_or_else(|| Error::Internal(format!("cover byte out of range: {v}")))
            })
            .collect(),
        InvokeBody::Json(other) => Err(Error::Internal(format!(
            "save_cover needs image bytes, got JSON {}",
            match other {
                serde_json::Value::Object(_) => "object",
                _ => "value",
            }
        ))),
    }
}

#[tauri::command]
pub async fn save_cover(
    request: Request<'_>,
    store: State<'_, SharedStore>,
    lib: State<'_, LibraryState>,
) -> Result<i64> {
    let hash = request
        .headers()
        .get("hash")
        .and_then(|h| h.to_str().ok())
        .filter(|h| covers::is_valid_hash(h))
        .ok_or_else(|| Error::Internal("save_cover needs a valid hash header".into()))?
        .to_owned();
    let bytes = image_bytes(request.body())?;
    if lock(&store)?.book(&hash)?.is_none() {
        return Err(Error::UnknownBook(hash));
    }
    let dir = lib.covers_dir.clone();
    let save_hash = hash.clone();
    let version = blocking(move || {
        let jpeg = covers::thumbnail(&bytes)
            .map_err(|e| Error::Internal(format!("bad cover image: {e}")))?;
        covers::save(&dir, &save_hash, &jpeg)?;
        Ok(now_ms())
    })
    .await?;
    lock(&store)?.set_cover_version(&hash, version)?;
    Ok(version)
}

/// The page could not render a cover: stop asking for this book.
#[tauri::command]
pub fn mark_no_cover(hash: String, store: State<'_, SharedStore>) -> Result<()> {
    Ok(lock(&store)?.set_cover_version(&hash, -1)?)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn nested_folders_overlap_siblings_do_not() {
        assert!(overlaps("C:/Books", "C:/Books/Comics"));
        assert!(overlaps("C:/books/comics", "C:/Books"));
        assert!(overlaps("C:/Books", "C:/Books"));
        assert!(!overlaps("C:/Books", "C:/Books2"));
        assert!(!overlaps("C:/Books/A", "C:/Books/B"));
    }

    #[test]
    fn cover_bytes_arrive_raw_on_desktop_and_as_json_on_android() {
        assert_eq!(
            image_bytes(&InvokeBody::Raw(vec![1, 2, 255])).unwrap(),
            [1, 2, 255]
        );
        let json = InvokeBody::Json(serde_json::json!([1, 2, 255]));
        assert_eq!(image_bytes(&json).unwrap(), [1, 2, 255]);
        assert!(image_bytes(&InvokeBody::Json(serde_json::json!([256]))).is_err());
        assert!(image_bytes(&InvokeBody::Json(serde_json::json!({"0": 1}))).is_err());
    }

    #[test]
    fn android_trees_overlap_by_document_id() {
        let tree = |id: &str| format!("content://com.android.externalstorage.documents/tree/{id}");
        assert!(overlaps(
            &tree("primary%3ABooks"),
            &tree("primary%3ABooks%2FComics")
        ));
        assert!(!overlaps(
            &tree("primary%3ABooks"),
            &tree("primary%3ABooks2")
        ));
        assert!(!overlaps(
            &tree("primary%3ABooks"),
            &tree("1234-ABCD%3ABooks")
        ));
    }
}
