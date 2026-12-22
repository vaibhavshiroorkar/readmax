use tauri::{AppHandle, State};

use super::{DownloadArgs, Fetched, Saved, name};
use crate::books::commands::SharedStore;
use crate::error::{Error, Result};
use crate::library::problems::commands::finish_download;

/// A catalog feed (OPDS 1 Atom or OPDS 2 JSON) as text.
#[tauri::command]
pub async fn catalog_fetch(url: String, app: AppHandle) -> Result<Fetched> {
    name::check_url(&url)?;
    fetch(app, url).await
}

/// Downloads a book into a library folder, then rescans that folder so the
/// book shows up. Emits `catalog-progress` on Windows; Android reports
/// through the plugin's `downloadProgress` event.
#[tauri::command]
pub async fn catalog_download(
    args: DownloadArgs,
    app: AppHandle,
    store: State<'_, SharedStore>,
) -> Result<Saved> {
    name::check_url(&args.url)?;
    let folder = folder(&store, args.folder_id)?;
    let (name, path) = download(app.clone(), args, folder.path).await?;
    let already = finish_download(&app, folder.id, path).await?;
    Ok(Saved { name, already })
}

/// Android: a folder added before 0.4.13 has read access only. Opens the
/// folder picker at it so the user can allow downloads in place. True when
/// the folder can now be written. The page names the folder by id, so it
/// can only ask about a folder already in the library.
#[tauri::command]
pub async fn catalog_allow_writes(
    folder_id: i64,
    app: AppHandle,
    store: State<'_, SharedStore>,
) -> Result<bool> {
    let folder = folder(&store, folder_id)?;
    allow_writes(app, folder.path).await
}

pub(crate) fn folder(
    store: &State<'_, SharedStore>,
    id: i64,
) -> Result<crate::library::models::Folder> {
    store
        .lock()
        .map_err(|_| Error::Internal("store lock poisoned".into()))?
        .folder(id)?
        .ok_or_else(|| Error::Internal(format!("no library folder {id}")))
}

#[cfg(desktop)]
async fn allow_writes(_app: AppHandle, _path: String) -> Result<bool> {
    // Windows folders are plain paths: there is no grant to widen.
    Ok(true)
}

#[cfg(mobile)]
async fn allow_writes(app: AppHandle, path: String) -> Result<bool> {
    use tauri_plugin_library::LibraryExt;
    let granted = crate::books::commands::blocking(move || {
        app.library()
            .grant_write(&path)
            .map_err(|e| Error::Internal(format!("folder picker: {e}")))
    })
    .await?;
    log::info!("CATALOG write access granted: {granted}");
    Ok(granted)
}

#[cfg(desktop)]
async fn fetch(app: AppHandle, url: String) -> Result<Fetched> {
    use tauri::Manager;
    app.state::<super::Http>().fetch_text(&url).await
}

/// The saved file's name and its path (Android: its URI).
#[cfg(desktop)]
async fn download(app: AppHandle, args: DownloadArgs, dir: String) -> Result<(String, String)> {
    use tauri::{Emitter, Manager};
    let http = app.state::<super::Http>();
    let url = args.url.clone();
    let path = http
        .download(
            &args.url,
            &args.mime,
            &args.title,
            args.author.as_deref(),
            std::path::Path::new(&dir),
            |percent| {
                let _ = app.emit(
                    "catalog-progress",
                    super::Progress {
                        url: url.clone(),
                        percent,
                    },
                );
            },
        )
        .await?;
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_default();
    log::info!("CATALOG saved {name} from {}", args.url);
    Ok((name, path.display().to_string()))
}

#[cfg(mobile)]
async fn fetch(app: AppHandle, url: String) -> Result<Fetched> {
    use tauri_plugin_library::{HttpGetArgs, LibraryExt};
    let got = crate::books::commands::blocking(move || {
        app.library()
            .http_get(HttpGetArgs { url })
            .map_err(|e| Error::Internal(e.to_string()))
    })
    .await?;
    Ok(Fetched {
        url: got.url,
        content_type: got.content_type,
        body: got.body,
    })
}

#[cfg(mobile)]
async fn download(app: AppHandle, args: DownloadArgs, tree: String) -> Result<(String, String)> {
    use tauri_plugin_library::{LibraryExt, TreeDownloadArgs};
    // Android trusts the feed's type: the file name is fixed before Kotlin
    // starts, so only this code decides names.
    let ext = name::extension(&args.mime, &args.url).ok_or_else(|| {
        Error::Internal(format!(
            "{} is not a book Readmax opens ({})",
            args.url, args.mime
        ))
    })?;
    let file = name::file_name(&args.title, args.author.as_deref(), ext);
    let url = args.url.clone();
    let saved = crate::books::commands::blocking(move || {
        app.library()
            .download_to_tree(TreeDownloadArgs {
                url,
                tree,
                name: file,
                cookies: false,
                user_agent: None,
            })
            .map_err(|e| Error::Internal(e.to_string()))
    })
    .await?;
    log::info!("CATALOG saved {} from {}", saved.name, args.url);
    Ok((saved.name, saved.uri))
}
