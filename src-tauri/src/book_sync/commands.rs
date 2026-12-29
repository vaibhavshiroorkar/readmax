//! Commands for the main folder and book sync. The page names books by hash
//! and folders by id; paths come from the store.

use super::{DownloadArgs, UploadArgs, Uploaded, place, protocol, queue};
use crate::books::commands::{SharedStore, blocking, lock};
use crate::error::{Error, Result};
use crate::library::LibraryState;
use crate::library::actions::remove_covers;
use crate::library::models::Folder;
use crate::library::worker::Job;
use crate::store::SyncLibrary;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use tauri::{AppHandle, Manager, State};

fn cache_dir(app: &AppHandle) -> Result<PathBuf> {
    let dir = app
        .path()
        .app_cache_dir()
        .map_err(|e| Error::Internal(format!("app cache folder: {e}")))?
        .join("booksync");
    std::fs::create_dir_all(&dir)?;
    Ok(dir)
}

/// The folder new books go to, or null when the library has no folder.
#[tauri::command]
pub fn main_folder(store: State<'_, SharedStore>) -> Result<Option<Folder>> {
    Ok(lock(&store)?.main_folder()?)
}

#[tauri::command]
pub fn set_main_folder(id: i64, store: State<'_, SharedStore>) -> Result<()> {
    if lock(&store)?.set_main_folder(id)? {
        Ok(())
    } else {
        Err(Error::Internal(format!("no library folder {id}")))
    }
}

/// Once, from the page: the folder downloads went to before the setting
/// existed. Ignored when the user already chose one.
#[tauri::command]
pub fn adopt_main_folder(id: i64, store: State<'_, SharedStore>) -> Result<()> {
    let s = lock(&store)?;
    if !s.main_folder_chosen()? && !s.set_main_folder(id)? {
        log::warn!("MAIN_FOLDER the old download folder {id} is gone; keeping the default");
    }
    Ok(())
}

/// The main folder, made when there is none: on Windows `Documents\Readmax`
/// (a test build has its own), added to the library. Android cannot make one
/// without the folder picker, so there it returns null and the page asks the
/// user to pick a folder.
#[tauri::command]
pub fn ensure_main_folder(
    app: AppHandle,
    store: State<'_, SharedStore>,
    lib: State<'_, LibraryState>,
) -> Result<Option<Folder>> {
    if let Some(f) = lock(&store)?.main_folder()? {
        return Ok(Some(f));
    }
    #[cfg(desktop)]
    {
        let dir = app
            .path()
            .document_dir()
            .map_err(|e| Error::Internal(format!("Documents folder: {e}")))?
            .join(crate::identity::books_folder_name(&app.config().identifier));
        std::fs::create_dir_all(&dir)?;
        let folder = {
            let s = lock(&store)?;
            let folder =
                s.add_folder(&dir.display().to_string(), crate::books::commands::now_ms())?;
            s.set_main_folder(folder.id)?;
            folder
        };
        lib.worker.queue(Job::Folder(folder.id))?;
        crate::library::commands::rewatch(&app)?;
        log::info!("MAIN_FOLDER made {}", dir.display());
        Ok(Some(folder))
    }
    #[cfg(mobile)]
    {
        let _ = (app, lib);
        Ok(None)
    }
}

/// Copies `source`, a file of the book from outside the library folders,
/// into the main folder, so it stays and syncs. False: no main folder.
pub(crate) async fn copy_into_main(app: AppHandle, hash: String, source: String) -> Result<bool> {
    let (main, name) = {
        let store = app.state::<SharedStore>();
        let s = lock(&store)?;
        let files = s.files_of(&hash)?;
        let Some(main) = s.main_folder()? else {
            log::warn!("OPEN_FILE no main folder, so {hash} stays where it is");
            return Ok(false);
        };
        let name = files
            .into_iter()
            .find(|f| f.path == source)
            .and_then(|f| f.name)
            .unwrap_or_else(|| crate::store::name_from_path(&source));
        (main, name)
    };
    let folder_id = main.id;
    let placer = app.clone();
    let saved = blocking(move || place::place(&placer, &main, &source, &name, false)).await?;
    log::info!("OPEN_FILE copied {hash} into the main folder as {saved}");
    app.state::<LibraryState>()
        .worker
        .queue(Job::Folder(folder_id))?;
    Ok(true)
}

#[tauri::command]
pub fn book_sync_library(store: State<'_, SharedStore>) -> Result<SyncLibrary> {
    Ok(lock(&store)?.sync_library()?)
}

/// Uploads one book to the Readmax folder in Drive (`parent`), resuming an
/// upload a previous run started.
#[tauri::command]
pub async fn book_sync_upload(
    token: String,
    hash: String,
    parent: String,
    app: AppHandle,
    store: State<'_, SharedStore>,
) -> Result<Uploaded> {
    let book = lock(&store)?
        .sync_library()?
        .books
        .into_iter()
        .find(|b| b.hash == hash)
        .ok_or_else(|| Error::UnknownBook(hash.clone()))?;
    let session_file = queue::session_file(&cache_dir(&app)?, &hash);
    let args = UploadArgs {
        token,
        size: u64::try_from(book.size).unwrap_or(0),
        path: book.path,
        name: book.name,
        parent,
        hash,
        session_file,
    };
    let done = upload(&app, args).await?;
    log::info!("BOOKSYNC uploaded {} as {}", book.hash, done.id);
    Ok(done)
}

#[cfg(desktop)]
async fn upload(_app: &AppHandle, args: UploadArgs) -> Result<Uploaded> {
    let http = super::desktop::client()?;
    super::desktop::upload(&http, &super::desktop::Endpoints::drive(), &args).await
}

#[cfg(mobile)]
async fn upload(app: &AppHandle, args: UploadArgs) -> Result<Uploaded> {
    use tauri_plugin_library::{DriveUploadArgs, LibraryExt};
    let app = app.clone();
    blocking(move || {
        let done = app
            .library()
            .drive_upload(DriveUploadArgs {
                token: args.token,
                uri: args.path,
                size: args.size,
                name: args.name,
                parent: args.parent,
                hash: args.hash,
                session_file: args.session_file,
            })
            .map_err(|e| Error::Internal(e.to_string()))?;
        Ok(Uploaded {
            id: done.id,
            md5: done.md5,
        })
    })
    .await
}

/// Replaces the list of books Android's job uploads with Readmax closed;
/// null empties it and stops the job. Windows has no such job.
#[tauri::command]
pub async fn book_sync_queue(
    request: Option<queue::QueueRequest>,
    app: AppHandle,
    store: State<'_, SharedStore>,
) -> Result<()> {
    #[cfg(desktop)]
    {
        let _ = (request, app, store);
        Ok(())
    }
    #[cfg(mobile)]
    {
        use tauri_plugin_library::{LibraryExt, UploadQueueArgs};
        let queue = match request {
            Some(r) => queue::build(r, lock(&store)?.sync_library()?, &cache_dir(&app)?),
            None => None,
        };
        let args = UploadQueueArgs {
            mobile_data: queue.as_ref().is_some_and(|q| q.mobile_data),
            queue: queue
                .map(|q| serde_json::to_string(&q))
                .transpose()
                .map_err(|e| Error::Internal(format!("upload list: {e}")))?,
        };
        blocking(move || {
            app.library()
                .set_upload_queue(args)
                .map_err(|e| Error::Internal(e.to_string()))
        })
        .await
    }
}

/// One book to fetch, as the page's plan names it (a Drive copy's fields).
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DriveCopy {
    token: String,
    file_id: String,
    hash: String,
    size: u64,
    md5: String,
    name: String,
}

/// Downloads one book from Drive into the main folder. The copy enters the
/// library only when its bytes match Drive's checksum and its partial MD5 is
/// the book's hash, so its reading place syncs too.
#[tauri::command]
pub async fn book_sync_download(
    copy: DriveCopy,
    app: AppHandle,
    store: State<'_, SharedStore>,
    lib: State<'_, LibraryState>,
) -> Result<()> {
    let DriveCopy {
        token,
        file_id,
        hash,
        size,
        md5,
        name,
    } = copy;
    let main = lock(&store)?
        .main_folder()?
        .ok_or_else(|| Error::Internal("Pick a main folder for synced books first.".into()))?;
    let part = cache_dir(&app)?.join(format!("{file_id}.part"));
    let args = DownloadArgs {
        token,
        file_id,
        size,
        part: part.display().to_string(),
    };
    download(&app, &args).await?;
    let checked = part.clone();
    let (h, m) = (hash.clone(), md5.clone());
    if let Err(why) =
        blocking(move || Ok(protocol::verify_download(&checked, size, &m, &h))).await?
    {
        let _ = std::fs::remove_file(&part);
        return Err(Error::Internal(format!("{name}: {why}")));
    }
    let folder_id = main.id;
    let placer = app.clone();
    let from = part.display().to_string();
    let file_name = name.clone();
    let saved = blocking(move || place::place(&placer, &main, &from, &file_name, true)).await?;
    {
        let s = lock(&store)?;
        // A book deleted here earlier but newer elsewhere: let the scan add it.
        s.allow_book_import(&hash)?;
        s.record_synced_book(&hash, folder_id)?;
    }
    lib.worker.queue(Job::Folder(folder_id))?;
    log::info!("BOOKSYNC downloaded {hash} as {saved}");
    Ok(())
}

#[cfg(desktop)]
async fn download(_app: &AppHandle, args: &DownloadArgs) -> Result<()> {
    let http = super::desktop::client()?;
    super::desktop::download(&http, &super::desktop::Endpoints::drive(), args).await
}

#[cfg(mobile)]
async fn download(app: &AppHandle, args: &DownloadArgs) -> Result<()> {
    use tauri_plugin_library::{DriveDownloadArgs, LibraryExt};
    let app = app.clone();
    let args = args.clone();
    blocking(move || {
        app.library()
            .drive_download(DriveDownloadArgs {
                token: args.token,
                file_id: args.file_id,
                size: args.size,
                part: args.part,
            })
            .map_err(|e| Error::Internal(e.to_string()))
    })
    .await
}

/// Applies a delete made on another device at `at`. True when the book left
/// this library; its downloaded copy goes too, the user's own files stay.
#[tauri::command]
pub fn book_sync_delete(
    hash: String,
    at: i64,
    app: AppHandle,
    store: State<'_, SharedStore>,
    lib: State<'_, LibraryState>,
) -> Result<bool> {
    let (custom, removed) = {
        let mut s = lock(&store)?;
        let custom = s.book(&hash)?.and_then(|b| b.custom_cover_version);
        (custom, s.apply_synced_delete(&hash, at)?)
    };
    let Some(paths) = removed else {
        return Ok(false);
    };
    for path in paths {
        if let Err(e) = place::remove(&app, &path) {
            log::error!("BOOKSYNC_REMOVE_FAILED {path}: {e}");
        }
    }
    lib.covers(|covers| remove_covers(covers, &hash, custom));
    log::info!("BOOKSYNC deleted {hash}, as another device did");
    Ok(true)
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DeviceState {
    /// A network that may cost money (mobile data). Always false on Windows.
    pub metered: bool,
    /// Free bytes where synced books go. None when the system does not say.
    pub free_bytes: Option<u64>,
}

#[tauri::command]
pub async fn book_sync_device(app: AppHandle) -> Result<DeviceState> {
    #[cfg(desktop)]
    {
        let _ = app;
        Ok(DeviceState {
            metered: false,
            free_bytes: None,
        })
    }
    #[cfg(mobile)]
    {
        use tauri_plugin_library::LibraryExt;
        blocking(move || {
            let s = app
                .library()
                .device_state()
                .map_err(|e| Error::Internal(e.to_string()))?;
            Ok(DeviceState {
                metered: s.metered,
                free_bytes: Some(s.free_bytes),
            })
        })
        .await
    }
}
