//! My files commands. The page sends folder ids and the ids a listing gave
//! it; `ops` checks each is inside that library folder before any change.
//! Every change queues a rescan of the folders it touched, so whatever the
//! records missed (a rule, a race with a running scan) is put right.

use super::DropTarget;
use super::disk::Disk;
use super::ops::{self, Added, Item, Outcome, Place};
use crate::books::commands::{SharedStore, blocking, now_ms};
use crate::error::{Error, Result};
use crate::library::LibraryState;
use crate::library::actions::remove_covers;
use crate::library::models::Folder;
use crate::library::worker::Job;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, State};

/// A place My files can open: a library folder, with its size.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Location {
    pub folder_id: i64,
    pub path: String,
    pub books: i64,
    pub bytes: i64,
    pub main: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Locations {
    pub folders: Vec<Location>,
    /// Books added from outside any folder.
    pub elsewhere: usize,
}

fn store_of(app: &AppHandle) -> State<'_, SharedStore> {
    app.state::<SharedStore>()
}

fn folder(app: &AppHandle, id: i64) -> Result<Folder> {
    let store = store_of(app);
    let s = store
        .lock()
        .map_err(|_| Error::Internal("the library database lock is poisoned".into()))?;
    s.folder(id)?
        .ok_or_else(|| Error::Internal("That folder is no longer in your library.".into()))
}

/// `recycle`: deletes go to the Recycle Bin (Windows; Android has none).
pub(crate) fn disk(app: &AppHandle, recycle: bool) -> Result<Box<dyn Disk>> {
    #[cfg(desktop)]
    {
        let _ = app;
        Ok(Box::new(super::disk::Desktop { recycle }))
    }
    #[cfg(mobile)]
    {
        let _ = recycle;
        let store = store_of(app);
        let s = store
            .lock()
            .map_err(|_| Error::Internal("the library database lock is poisoned".into()))?;
        let trees = s.folders()?.into_iter().map(|f| f.path).collect();
        Ok(Box::new(super::disk::Android {
            app: app.clone(),
            trees,
        }))
    }
}

fn rescan(app: &AppHandle, ids: &[i64]) {
    let lib = app.state::<LibraryState>();
    for id in ids {
        if let Err(e) = lib.worker.queue(Job::Folder(*id)) {
            log::error!("MYFILES_RESCAN_FAILED {id}: {e}");
        }
    }
}

#[tauri::command]
pub fn files_locations(store: State<'_, SharedStore>) -> Result<Locations> {
    let s = store
        .lock()
        .map_err(|_| Error::Internal("the library database lock is poisoned".into()))?;
    let main = s.main_folder()?.map(|f| f.id);
    let bytes = s.folder_bytes()?;
    let mut folders: Vec<Location> = s
        .folders()?
        .into_iter()
        .map(|f| Location {
            main: Some(f.id) == main,
            bytes: bytes.get(&f.id).copied().unwrap_or(0),
            folder_id: f.id,
            books: f.books,
            path: f.path,
        })
        .collect();
    folders.sort_by_key(|l| !l.main);
    let elsewhere = s
        .library_files()?
        .iter()
        .filter(|f| f.file.folder_id.is_none() && !f.file.missing)
        .count();
    Ok(Locations { folders, elsewhere })
}

/// A folder's rows. `folder_id` None: the books from outside any folder.
/// `dir` None: the library folder's top.
#[tauri::command]
pub async fn files_list(
    folder_id: Option<i64>,
    dir: Option<String>,
    app: AppHandle,
) -> Result<Vec<Item>> {
    blocking(move || {
        let store = store_of(&app);
        let Some(id) = folder_id else {
            return ops::elsewhere(store.inner());
        };
        let folder = folder(&app, id)?;
        let dir = dir.unwrap_or_else(|| folder.path.clone());
        ops::list(store.inner(), &folder, &dir)
    })
    .await
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NewFolderArgs {
    folder_id: i64,
    dir: String,
    name: String,
}

#[tauri::command]
pub async fn files_new_folder(args: NewFolderArgs, app: AppHandle) -> Result<String> {
    blocking(move || {
        let folder = folder(&app, args.folder_id)?;
        ops::new_folder(disk(&app, true)?.as_ref(), &folder, &args.dir, &args.name)
    })
    .await
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RenameArgs {
    folder_id: i64,
    dir: String,
    id: String,
    name: String,
}

#[tauri::command]
pub async fn files_rename(args: RenameArgs, app: AppHandle) -> Result<String> {
    blocking(move || {
        let folder = folder(&app, args.folder_id)?;
        let store = store_of(&app);
        let new = ops::rename(
            store.inner(),
            disk(&app, true)?.as_ref(),
            &folder,
            &args.dir,
            &args.id,
            &args.name,
        )?;
        rescan(&app, &[folder.id]);
        Ok(new)
    })
    .await
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MoveArgs {
    from_folder: i64,
    from_dir: String,
    ids: Vec<String>,
    to_folder: i64,
    to_dir: String,
}

#[tauri::command]
pub async fn files_move(args: MoveArgs, app: AppHandle) -> Result<Outcome> {
    blocking(move || {
        let from = folder(&app, args.from_folder)?;
        let to = folder(&app, args.to_folder)?;
        let store = store_of(&app);
        let out = ops::move_items(
            store.inner(),
            disk(&app, true)?.as_ref(),
            Place {
                folder: &from,
                dir: &args.from_dir,
            },
            &args.ids,
            Place {
                folder: &to,
                dir: &args.to_dir,
            },
        )?;
        rescan(&app, &[from.id, to.id]);
        Ok(out)
    })
    .await
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeleteArgs {
    /// None: books added from outside any folder.
    folder_id: Option<i64>,
    ids: Vec<String>,
}

/// Deletes files and folders. A book whose last copy goes is deleted from
/// the library, which book sync then deletes on the other devices.
#[tauri::command]
pub async fn files_delete(args: DeleteArgs, app: AppHandle) -> Result<Outcome> {
    blocking(move || {
        let folder = args.folder_id.map(|id| folder(&app, id)).transpose()?;
        let store = store_of(&app);
        // Custom covers are found by version, which goes with the book.
        let covers: Vec<(String, Option<i64>)> = {
            let s = store
                .lock()
                .map_err(|_| Error::Internal("the library database lock is poisoned".into()))?;
            s.all_books()?
                .into_iter()
                .map(|b| (b.hash, b.custom_cover_version))
                .collect()
        };
        let out = ops::delete_items(
            store.inner(),
            disk(&app, true)?.as_ref(),
            folder.as_ref(),
            &args.ids,
            now_ms(),
        )?;
        let lib = app.state::<LibraryState>();
        for hash in &out.gone {
            let custom = covers.iter().find(|(h, _)| h == hash).and_then(|(_, v)| *v);
            lib.covers(|covers| remove_covers(covers, hash, custom));
        }
        if let Some(folder) = &folder {
            rescan(&app, &[folder.id]);
        }
        Ok(out)
    })
    .await
}

/// Asks for book files with the system picker and copies them into `dir`.
#[tauri::command]
pub async fn files_add(folder_id: i64, dir: String, app: AppHandle) -> Result<Added> {
    let sources = pick_sources(app.clone()).await?;
    if sources.is_empty() {
        return Ok(Added::default());
    }
    copy_in(app, folder_id, dir, sources).await
}

/// Copies files into a folder, then rescans it to add the books.
pub(crate) async fn copy_in(
    app: AppHandle,
    folder_id: i64,
    dir: String,
    sources: Vec<String>,
) -> Result<Added> {
    blocking(move || {
        let folder = folder(&app, folder_id)?;
        let store = store_of(&app);
        let out = ops::add_files(
            store.inner(),
            disk(&app, true)?.as_ref(),
            &folder,
            &dir,
            &sources,
        )?;
        rescan(&app, &[folder.id]);
        Ok(out)
    })
    .await
}

#[cfg(desktop)]
async fn pick_sources(app: AppHandle) -> Result<Vec<String>> {
    use tauri_plugin_dialog::DialogExt;
    let picked = blocking(move || {
        Ok(app
            .dialog()
            .file()
            .add_filter("Books", crate::books::BOOK_FORMATS)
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

#[cfg(mobile)]
async fn pick_sources(app: AppHandle) -> Result<Vec<String>> {
    use tauri_plugin_library::LibraryExt;
    blocking(move || {
        Ok(app
            .library()
            .pick_files()
            .map_err(|e| Error::Internal(format!("file picker: {e}")))?
            .uris)
    })
    .await
}

/// The folder open in My files, so a drop on the window goes into it.
/// None when My files shows no folder.
#[tauri::command]
pub fn files_drop_target(
    folder_id: Option<i64>,
    dir: Option<String>,
    target: State<'_, DropTarget>,
    app: AppHandle,
) -> Result<()> {
    let next = match (folder_id, dir) {
        (Some(id), Some(dir)) => {
            let folder = folder(&app, id)?;
            if !super::paths::contains(&folder.path, &dir) {
                return Err(Error::Internal(
                    "That is not in your library folders.".into(),
                ));
            }
            Some((id, dir))
        }
        _ => None,
    };
    *target
        .0
        .lock()
        .map_err(|_| Error::Internal("the drop target lock is poisoned".into()))? = next;
    Ok(())
}
