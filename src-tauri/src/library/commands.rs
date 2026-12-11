//! Library commands. As with books, the page never passes a path: the folder
//! dialog runs here, the picked path waits here until the user confirms, and
//! everything after that uses folder ids and book hashes.

use super::LibraryState;
use super::covers;
use super::models::{FileEntry, Folder, Shelf};
use super::rules::{Matcher, Rules};
use super::scan::{self, Preview};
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
/// folders at once, so ReadMax refuses the second one.
pub fn overlaps(a: &Path, b: &Path) -> bool {
    let norm = |p: &Path| PathBuf::from(p.to_string_lossy().to_lowercase());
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
    prepare_pick(path, &store, &lib).await.map(Some)
}

/// The dialog plugin has no folder picker on mobile. Android library folders
/// come through the Storage Access Framework in M4.
#[cfg(mobile)]
#[tauri::command]
pub async fn pick_library_folder() -> Result<Option<Preview>> {
    Err(Error::Internal(
        "library folders are not available on Android yet".into(),
    ))
}

/// Checks a chosen folder against the library, previews it, and holds it for
/// `add_picked_folder`.
async fn prepare_pick(
    path: PathBuf,
    store: &State<'_, SharedStore>,
    lib: &State<'_, LibraryState>,
) -> Result<Preview> {
    let (rules, existing) = {
        let s = lock(store)?;
        (load_rules(&s)?, s.folders()?)
    };
    if let Some(f) = existing
        .iter()
        .find(|f| overlaps(&path, Path::new(&f.path)))
    {
        return Err(Error::Internal(format!(
            "{} overlaps a library folder you already have: {}",
            path.display(),
            f.path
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
    let folder = lock(&store)?.add_folder(&path.to_string_lossy(), now_ms())?;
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
    prepare_pick(PathBuf::from(path), &store, &lib).await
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
    blocking(move || scan::preview(Path::new(&folder.path), &rules, &known)).await
}

#[tauri::command]
pub fn rescan_folder(id: Option<i64>, lib: State<'_, LibraryState>) -> Result<()> {
    lib.worker.queue(id.map_or(Job::All, Job::Folder))
}

#[tauri::command]
pub fn remove_folder(id: i64, app: AppHandle, store: State<'_, SharedStore>) -> Result<()> {
    lock(&store)?.remove_folder(id)?;
    rewatch(&app)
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
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err(Error::Internal("save_cover needs raw image bytes".into()));
    };
    if lock(&store)?.book(&hash)?.is_none() {
        return Err(Error::UnknownBook(hash));
    }
    let bytes = bytes.clone();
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
        let p = Path::new;
        assert!(overlaps(p("C:/Books"), p("C:/Books/Comics")));
        assert!(overlaps(p("C:/books/comics"), p("C:/Books")));
        assert!(overlaps(p("C:/Books"), p("C:/Books")));
        assert!(!overlaps(p("C:/Books"), p("C:/Books2")));
        assert!(!overlaps(p("C:/Books/A"), p("C:/Books/B")));
    }
}
