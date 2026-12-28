//! Book commands. The frontend never passes a file path to read: it gets books
//! from the file dialog or the recent list, and reads them by hash. So scripts in
//! a book cannot ask Rust for arbitrary files.

use super::hash::{partial_md5, partial_md5_of};
use super::models::{BookEntry, Locator, Position, ReadMark};
use crate::error::{Error, Result};
use crate::library::LibraryState;
use crate::library::problems::{self, Adding, Already};
use crate::library::scan::import_single;
use crate::library::source::{self, format_of};
use crate::library::worker::Job;
use crate::store::Store;
use std::io::{Read, Seek};
use std::path::Path;
use std::sync::{Mutex, MutexGuard};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager, State, ipc::Response};
#[cfg(desktop)]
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
    /// The name as the file's provider gives it.
    pub name: String,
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
            "Readmax opens {} files, and cannot tell what \"{}\" is",
            super::FORMAT_NAMES,
            entry.name
        )));
    }
    Ok(FileInfo {
        name: entry.name,
        size: entry.size,
        mtime: entry.mtime,
        format,
    })
}

/// Adds a picked file with its metadata and cover.
pub(crate) async fn add_single(app: AppHandle, path: String) -> Result<BookEntry> {
    blocking(move || {
        let hash = partial_md5(Path::new(&path))?;
        let covers = app.state::<LibraryState>().covers_dir.clone();
        import_single(
            app.state::<SharedStore>().inner(),
            &covers,
            &path,
            &hash,
            now_ms(),
        )
    })
    .await
}

/// What adding one file did.
pub(crate) enum AddResult {
    Added(Box<BookEntry>),
    /// The library has this very file, so nothing was added.
    Already(Already),
}

/// Adds a file the user picked or dropped, and copies it into the main
/// folder. The book opens from where it is; the copy is for the library and
/// sync. A failure is kept for Library problems.
pub(crate) async fn add_opened(app: AppHandle, path: String) -> Result<AddResult> {
    let result = add_new(app.clone(), path.clone()).await;
    track_add(&app, &path, result.as_ref().err());
    result
}

/// Lists a file that could not be added, or clears it once it could.
pub(crate) fn track_add(app: &AppHandle, path: &str, error: Option<&Error>) {
    let store = app.state::<SharedStore>();
    if let Err(e) = problems::track_add(store.inner(), path, error, now_ms()) {
        log::error!("TRACK_ADD_FAILED {path}: {e}");
    }
}

async fn add_new(app: AppHandle, path: String) -> Result<AddResult> {
    let (handle, file) = (app.clone(), path.clone());
    let (name, hash, adding) = blocking(move || {
        // Refuses a file that is no book before it is read.
        let name = file_info(Path::new(&file))?.name;
        let hash = partial_md5(Path::new(&file))?;
        let store = handle.state::<SharedStore>();
        let adding = problems::adding(store.inner(), &hash, &file)?;
        Ok((name, hash, adding))
    })
    .await?;
    if let Adding::Already(path) = adding {
        return Ok(AddResult::Already(Already { name, path, hash }));
    }
    let book = add_single(app.clone(), path.clone()).await?;
    if let Adding::InFolder(id) = adding {
        app.state::<LibraryState>().worker.queue(Job::Folder(id))?;
    } else if let Err(e) =
        crate::book_sync::commands::copy_into_main(app, book.hash.clone(), path).await
    {
        log::error!("OPEN_FILE_COPY_FAILED {}: {e}", book.hash);
    }
    Ok(AddResult::Added(Box::new(book)))
}

/// What a pick added, what the library had already, and a line for each file
/// it could not add.
#[derive(Debug, Default, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PickedBooks {
    pub added: Vec<BookEntry>,
    pub already: Vec<Already>,
    pub failed: Vec<String>,
}

/// Shows the system file dialog for one or more books and adds each. All
/// lists are empty when the user cancels. One bad file does not stop the rest.
#[tauri::command]
pub async fn pick_books(app: AppHandle) -> Result<PickedBooks> {
    let mut out = PickedBooks::default();
    for path in pick_book_paths(app.clone()).await? {
        match add_opened(app.clone(), path.clone()).await {
            Ok(AddResult::Added(book)) => out.added.push(*book),
            Ok(AddResult::Already(already)) => out.already.push(already),
            Err(e) => {
                log::error!("PICK_ADD_FAILED {path}: {e}");
                out.failed.push(format!("{}: {e}", shown_name(&path)));
            }
        }
    }
    Ok(out)
}

/// The last part of a path or content URI, for a message. A document URI
/// keeps its folders in one escaped part: `primary%3ADownload%2FDune.epub`.
fn shown_name(path: &str) -> &str {
    let last = path.rsplit(['/', '\\']).next().unwrap_or(path);
    let upper = last.to_ascii_uppercase();
    match upper.rfind("%2F") {
        Some(i) => &last[i + 3..],
        None => last,
    }
}

#[cfg(desktop)]
pub(crate) async fn pick_book_paths(app: AppHandle) -> Result<Vec<String>> {
    let picked = blocking(move || {
        Ok(app
            .dialog()
            .file()
            .add_filter("Books", super::BOOK_FORMATS)
            .blocking_pick_files())
    })
    .await?;
    picked
        .unwrap_or_default()
        .into_iter()
        .map(|f| {
            f.into_path()
                .map(|p| p.display().to_string())
                .map_err(|e| Error::Internal(format!("unusable file path: {e}")))
        })
        .collect()
}

/// Android: our own picker, not the dialog plugin's. Its grant ends when the
/// app stops, so a book opened that way failed after a restart with a
/// permission error. This one keeps read access, as library folders do.
#[cfg(mobile)]
pub(crate) async fn pick_book_paths(app: AppHandle) -> Result<Vec<String>> {
    use tauri_plugin_library::LibraryExt;
    let picked = blocking(move || {
        app.library()
            .pick_books()
            .map_err(|e| Error::Internal(format!("file picker: {e}")))
    })
    .await?;
    Ok(picked.uris)
}

/// Debug builds only: opens a path without the dialog, for automated checks.
#[tauri::command]
pub async fn debug_open_path(path: String, app: AppHandle) -> Result<BookEntry> {
    if !cfg!(debug_assertions) {
        return Err(Error::Internal(
            "debug_open_path is disabled in release builds".into(),
        ));
    }
    add_single(app, path).await
}

#[tauri::command]
pub fn recent_books(limit: u32, store: State<'_, SharedStore>) -> Result<Vec<BookEntry>> {
    Ok(lock(&store)?.recent_books(limit)?)
}

/// Returns the file's bytes from the first present copy whose content still
/// matches. A copy that is gone is flagged missing; one whose content changed
/// is skipped (the next scan files it under its new hash).
#[tauri::command]
pub async fn read_book(
    hash: String,
    record_open: Option<bool>,
    store: State<'_, SharedStore>,
) -> Result<Response> {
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
    if record_open.unwrap_or(true) {
        s.touch_book(&hash, now_ms())?;
    }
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

/// Rename: shows the book under `title` without touching its file. None
/// or blank goes back to the book's own title.
#[tauri::command]
pub fn set_book_title(
    hash: String,
    title: Option<String>,
    store: State<'_, SharedStore>,
) -> Result<()> {
    Ok(lock(&store)?.set_custom_title(&hash, title.as_deref())?)
}

/// Marks books To read or Finished by hand; None clears their marks.
#[tauri::command]
pub fn set_read_mark(
    hashes: Vec<String>,
    mark: Option<ReadMark>,
    store: State<'_, SharedStore>,
) -> Result<()> {
    Ok(lock(&store)?.set_read_mark(&hashes, mark)?)
}

/// Adds books to the favourites, or takes them out.
#[tauri::command]
pub fn set_favourite(
    hashes: Vec<String>,
    favourite: bool,
    store: State<'_, SharedStore>,
) -> Result<()> {
    Ok(lock(&store)?.set_favourite(&hashes, favourite)?)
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
    fn a_failed_pick_names_the_file() {
        assert_eq!(shown_name(r"C:\Books\Dune.epub"), "Dune.epub");
        assert_eq!(shown_name("/home/me/Dune.epub"), "Dune.epub");
        assert_eq!(
            shown_name("content://com.android.providers/document/primary%3ADownload%2FDune.epub"),
            "Dune.epub"
        );
    }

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
