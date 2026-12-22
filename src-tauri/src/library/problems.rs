//! Settings > Library problems, and what keeps new duplicates out
//! (docs/superpowers/specs/2026-12-22-library-problems-design.md).

use super::my_files::disk::Disk;
use super::my_files::paths;
use super::same::{library_copy, lock, other_copy, same_contents, same_file};
use super::source;
use crate::books::BOOK_FORMATS;
use crate::books::hash::partial_md5;
use crate::books::models::BookEntry;
use crate::error::{Error, Result};
use crate::store::{ExtraCopies, FailedFile, Failure, Store, name_from_path};
use serde::Serialize;
use std::path::Path;
use std::sync::Mutex;

/// A file the user added that the library already has.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Already {
    /// The name of the file the user picked.
    pub name: String,
    /// Where the library's own copy is.
    pub path: String,
    pub hash: String,
}

/// Where a file the user adds should go.
#[derive(Debug, PartialEq)]
pub enum Adding {
    /// The library has it, at this path.
    Already(String),
    /// It sits in this library folder and only needs a scan.
    InFolder(i64),
    /// It is new here: copy it into the main folder.
    Copy,
}

pub fn adding(store: &Mutex<Store>, hash: &str, file: &str) -> Result<Adding> {
    if let Some(copy) = library_copy(store, hash, file)? {
        return Ok(Adding::Already(copy));
    }
    let folders = lock(store)?.folders()?;
    Ok(
        match folders.iter().find(|f| paths::contains(&f.path, file)) {
            Some(folder) => Adding::InFolder(folder.id),
            None => Adding::Copy,
        },
    )
}

/// After a download landed in a library folder as `saved`. When the library
/// already has that book, the new file goes again and the book is returned.
/// Else the file stays, and a book removed from the library may come back.
pub fn settle_download(
    store: &Mutex<Store>,
    disk: &dyn Disk,
    saved: &str,
) -> Result<Option<BookEntry>> {
    let hash = partial_md5(Path::new(saved))?;
    let Some(copy) = other_copy(store, &hash, saved)? else {
        lock(store)?.allow_book_import(&hash)?;
        return Ok(None);
    };
    disk.delete(saved)?;
    log::info!("DOWNLOAD_ALREADY_HERE {saved} is {copy}, so it was not kept");
    let s = lock(store)?;
    // The folder watcher may have recorded the file in between.
    s.forget_path(saved)?;
    Ok(s.book(&hash)?)
}

#[derive(Debug, Default, PartialEq, Serialize)]
pub struct KeptOne {
    pub deleted: usize,
    /// The files are not the same after all, so nothing was deleted.
    pub differ: bool,
    /// One line per file that could not be deleted.
    pub failed: Vec<String>,
}

/// Deletes every other file of the book in the library folders. `keep` is
/// compared with each of them in full first.
pub fn keep_one(
    store: &Mutex<Store>,
    disk: &dyn Disk,
    hash: &str,
    keep: &str,
    now: i64,
) -> Result<KeptOne> {
    let files = lock(store)?.files_of(hash)?;
    let (kept, others): (Vec<_>, Vec<_>) = files
        .into_iter()
        .filter(|f| !f.missing && f.folder_id.is_some())
        .partition(|f| f.path == keep);
    if kept.is_empty() {
        return Err(Error::Internal(
            "That file is no longer in your library folders.".into(),
        ));
    }
    // Fails here when `keep` cannot be read, so a missing file below is one
    // of the others.
    drop(source::open(keep)?);
    let mut doomed = Vec::new();
    for other in others {
        if same_file(keep, &other.path) {
            continue;
        }
        match same_contents(keep, &other.path) {
            Ok(true) => doomed.push(other.path),
            Ok(false) => {
                return Ok(KeptOne {
                    differ: true,
                    ..KeptOne::default()
                });
            }
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
                lock(store)?.set_file_missing(&other.path, true)?;
            }
            Err(e) => return Err(e.into()),
        }
    }
    let mut out = KeptOne::default();
    for path in doomed {
        match disk.delete(&path) {
            Ok(()) => {
                lock(store)?.forget_files(std::slice::from_ref(&path), now)?;
                out.deleted += 1;
            }
            Err(e) => {
                log::error!("KEEP_ONE_DELETE_FAILED {path}: {e}");
                out.failed.push(format!("{}: {e}", name_from_path(&path)));
            }
        }
    }
    Ok(out)
}

/// Records how adding `path` went, so a failure is listed until it works.
/// A file that is no book at all is refused, not listed.
pub fn track_add(store: &Mutex<Store>, path: &str, error: Option<&Error>, now: i64) -> Result<()> {
    let Some(error) = error else {
        return Ok(lock(store)?.clear_failed_file(path)?);
    };
    let stat = source::stat(path).ok();
    let name = stat
        .as_ref()
        .map(|e| e.name.clone())
        .filter(|n| !n.is_empty())
        .unwrap_or_else(|| name_from_path(path));
    if !BOOK_FORMATS.contains(&source::format_of(&name).as_str()) {
        return Ok(());
    }
    lock(store)?.note_failed_file(
        &FailedFile {
            path,
            folder_id: None,
            name: &name,
            message: &error.to_string(),
            size: stat.as_ref().map_or(0, |e| e.size),
            mtime: stat.as_ref().map_or(0, |e| e.mtime),
        },
        now,
    )?;
    Ok(())
}

#[derive(Debug, Serialize)]
pub struct Problems {
    failures: Vec<Failure>,
    extras: Vec<ExtraCopies>,
}

pub mod commands {
    use super::*;
    use crate::books::commands::{
        SharedStore, add_opened, blocking, lock as lock_state, now_ms, pick_book_paths,
    };
    use crate::library::LibraryState;
    use crate::library::my_files::commands::disk;
    use crate::library::worker::Job;
    use tauri::{AppHandle, Manager, State};

    /// Checks a download that just landed in the folder, then queues its
    /// scan. If the check itself fails, the download is kept.
    pub(crate) async fn finish_download(
        app: &AppHandle,
        folder_id: i64,
        saved: String,
    ) -> Result<Option<BookEntry>> {
        let handle = app.clone();
        let already = blocking(move || {
            let store = handle.state::<SharedStore>();
            // Readmax made this file a moment ago: no Recycle Bin for it.
            let settled = disk(&handle, false)
                .and_then(|disk| settle_download(store.inner(), disk.as_ref(), &saved));
            Ok(settled.unwrap_or_else(|e| {
                log::error!("DOWNLOAD_CHECK_FAILED {saved}, so it is kept: {e}");
                None
            }))
        })
        .await?;
        app.state::<LibraryState>()
            .worker
            .queue(Job::Folder(folder_id))?;
        Ok(already)
    }

    #[tauri::command]
    pub fn library_problems(store: State<'_, SharedStore>) -> Result<Problems> {
        let s = lock_state(&store)?;
        Ok(Problems {
            failures: s.failures()?,
            extras: s.extra_copies()?,
        })
    }

    #[derive(Debug, Serialize)]
    #[serde(rename_all = "camelCase")]
    pub enum Retried {
        Added,
        /// The folder is being scanned; the list changes when that ends.
        Scanning,
        /// The file is no longer there, so its row is cleared.
        Gone,
    }

    /// Tries a file that was not imported again.
    #[tauri::command]
    pub async fn retry_failed_file(id: i64, app: AppHandle) -> Result<Retried> {
        let failure = lock_state(&app.state::<SharedStore>())?.failure(id)?;
        let Some((path, folder_id)) = failure.and_then(|f| Some((f.path?, f.folder_id))) else {
            return Err(Error::Internal("That file is no longer listed.".into()));
        };
        if let Some(folder_id) = folder_id {
            app.state::<LibraryState>()
                .worker
                .queue(Job::Folder(folder_id))?;
            return Ok(Retried::Scanning);
        }
        let file = path.clone();
        let gone = blocking(move || {
            Ok(source::open(&file).is_err_and(|e| e.kind() == std::io::ErrorKind::NotFound))
        })
        .await?;
        if gone {
            lock_state(&app.state::<SharedStore>())?.clear_failed_file(&path)?;
            return Ok(Retried::Gone);
        }
        add_opened(app, path).await.map(|_| Retried::Added)
    }

    #[tauri::command]
    pub fn dismiss_failure(id: i64, store: State<'_, SharedStore>) -> Result<()> {
        Ok(lock_state(&store)?.dismiss_failure(id)?)
    }

    /// The reader says how opening a book went. `error` None: it opened.
    #[tauri::command]
    pub fn note_open(
        hash: String,
        error: Option<String>,
        store: State<'_, SharedStore>,
    ) -> Result<()> {
        let s = lock_state(&store)?;
        match error {
            Some(message) => s.note_open_failure(&hash, &message, now_ms())?,
            None => s.clear_open_failure(&hash)?,
        }
        Ok(())
    }

    #[derive(Debug, Serialize)]
    #[serde(rename_all = "camelCase")]
    pub enum Located {
        Found,
        /// The picked file is another book.
        Different,
        Cancelled,
    }

    /// Asks for the file of a missing book. Only one with the book's own id
    /// is taken, so its reading place still fits.
    #[tauri::command]
    pub async fn locate_book(hash: String, app: AppHandle) -> Result<Located> {
        let picked = pick_book_paths(app.clone()).await?;
        if picked.is_empty() {
            return Ok(Located::Cancelled);
        }
        for path in picked {
            let file = path.clone();
            if blocking(move || Ok(partial_md5(Path::new(&file))?)).await? == hash {
                add_opened(app, path).await?;
                return Ok(Located::Found);
            }
        }
        Ok(Located::Different)
    }

    /// `keep` is a path `library_problems` gave; it is checked against the
    /// book's own files.
    #[tauri::command]
    pub async fn keep_one_copy(hash: String, keep: String, app: AppHandle) -> Result<KeptOne> {
        blocking(move || {
            let store = app.state::<SharedStore>();
            let disk = disk(&app, true)?;
            keep_one(store.inner(), disk.as_ref(), &hash, &keep, now_ms())
        })
        .await
    }
}

#[cfg(all(test, desktop))]
mod tests {
    use super::*;
    use crate::library::models::Folder;
    use crate::library::my_files::disk::Desktop;
    use std::fs;
    use std::path::PathBuf;

    const DISK: Desktop = Desktop { recycle: false };

    struct Lib {
        tmp: tempfile::TempDir,
        folder: Folder,
        store: Mutex<Store>,
    }

    fn lib() -> Lib {
        let tmp = tempfile::tempdir().unwrap();
        let root = tmp.path().join("Readmax");
        fs::create_dir_all(&root).unwrap();
        let s = Store::in_memory().unwrap();
        let folder = s.add_folder(&root.display().to_string(), 1).unwrap();
        Lib {
            tmp,
            folder,
            store: Mutex::new(s),
        }
    }

    impl Lib {
        fn file(&self, rel: &str, bytes: &[u8]) -> String {
            let mut p: PathBuf = self.tmp.path().into();
            p.extend(rel.split('/'));
            fs::create_dir_all(p.parent().unwrap()).unwrap();
            fs::write(&p, bytes).unwrap();
            p.display().to_string()
        }

        /// A book file on the disk that a scan recorded.
        fn book(&self, rel: &str, bytes: &[u8]) -> (String, String) {
            let path = self.file(rel, bytes);
            let hash = partial_md5(Path::new(&path)).unwrap();
            let s = self.store.lock().unwrap();
            s.ensure_book(&hash, "pdf", 1).unwrap();
            let size = bytes.len() as i64;
            s.upsert_file(&path, &hash, Some(self.folder.id), size, 1, 1)
                .unwrap();
            (path, hash)
        }
    }

    /// The same bytes but for one between the id's samples.
    fn twin(v: &[u8]) -> Vec<u8> {
        let mut v = v.to_vec();
        v[3000] ^= 1;
        v
    }

    #[test]
    fn adding_a_book_the_library_has_adds_nothing() {
        let l = lib();
        let bytes = vec![7u8; 10_000];
        let (dune, hash) = l.book("Readmax/Dune.pdf", &bytes);
        let same = l.file("Downloads/Dune copy.pdf", &bytes);
        assert_eq!(
            adding(&l.store, &hash, &same).unwrap(),
            Adding::Already(dune.clone())
        );
        assert_eq!(
            adding(&l.store, &hash, &dune).unwrap(),
            Adding::Already(dune)
        );
        let edited = l.file("Downloads/Dune notes.pdf", &twin(&bytes));
        assert_eq!(adding(&l.store, &hash, &edited).unwrap(), Adding::Copy);
    }

    #[test]
    fn a_file_already_in_a_folder_is_scanned_not_copied() {
        let l = lib();
        let new = l.file("Readmax/New.pdf", b"new");
        let hash = partial_md5(Path::new(&new)).unwrap();
        assert_eq!(
            adding(&l.store, &hash, &new).unwrap(),
            Adding::InFolder(l.folder.id)
        );
    }

    #[test]
    fn a_download_the_library_has_is_dropped_and_the_old_file_stays() {
        let l = lib();
        let bytes = vec![7u8; 10_000];
        let (dune, hash) = l.book("Readmax/Dune.pdf", &bytes);
        // The watcher recorded the download before the check ran.
        let (saved, _) = l.book("Readmax/Dune (2).pdf", &bytes);
        let book = settle_download(&l.store, &DISK, &saved).unwrap().unwrap();
        assert_eq!(book.hash, hash);
        assert!(Path::new(&dune).is_file());
        assert!(!Path::new(&saved).exists());
        assert_eq!(l.store.lock().unwrap().files_of(&hash).unwrap().len(), 1);
    }

    #[test]
    fn a_new_download_is_kept_even_once_the_watcher_recorded_it() {
        let l = lib();
        let (saved, _) = l.book("Readmax/Dune.pdf", b"dune");
        assert_eq!(settle_download(&l.store, &DISK, &saved).unwrap(), None);
        assert!(Path::new(&saved).is_file());
    }

    #[test]
    fn an_edited_download_is_kept() {
        let l = lib();
        let bytes = vec![7u8; 10_000];
        l.book("Readmax/Dune.pdf", &bytes);
        let saved = l.file("Readmax/Dune (2).pdf", &twin(&bytes));
        assert_eq!(settle_download(&l.store, &DISK, &saved).unwrap(), None);
        assert!(Path::new(&saved).is_file());
    }

    #[test]
    fn downloading_a_removed_book_lets_it_back_in() {
        let l = lib();
        let (path, hash) = l.book("Readmax/Dune.pdf", b"dune");
        l.store.lock().unwrap().delete_book(&hash, 5).unwrap();
        fs::remove_file(&path).unwrap();
        let saved = l.file("Readmax/Dune.pdf", b"dune");
        assert_eq!(settle_download(&l.store, &DISK, &saved).unwrap(), None);
        assert!(!l.store.lock().unwrap().book_was_deleted(&hash).unwrap());
    }

    #[test]
    fn keeping_one_copy_deletes_the_others() {
        let l = lib();
        let (a, hash) = l.book("Readmax/Emma.pdf", b"emma");
        let (b, _) = l.book("Readmax/Old/Emma.pdf", b"emma");
        let original = l.file("Downloads/Emma.pdf", b"emma");
        l.store
            .lock()
            .unwrap()
            .upsert_file(&original, &hash, None, 4, 1, 1)
            .unwrap();
        let out = keep_one(&l.store, &DISK, &hash, &b, 9).unwrap();
        assert_eq!((out.deleted, out.differ), (1, false));
        assert!(!Path::new(&a).exists());
        assert!(Path::new(&b).is_file());
        assert!(Path::new(&original).is_file(), "outside the folders");
        let s = l.store.lock().unwrap();
        assert!(s.book(&hash).unwrap().is_some());
        assert!(s.extra_copies().unwrap().is_empty());
        // Sync still lists the book and no delete, so Drive and the other
        // devices keep theirs (bookSync.test.ts has the other half).
        let sync = s.sync_library().unwrap();
        assert_eq!(sync.books.len(), 1);
        assert_eq!(sync.books[0].hash, hash);
        assert!(sync.deleted.is_empty());
    }

    #[test]
    fn files_that_differ_are_all_kept() {
        let l = lib();
        let bytes = vec![7u8; 10_000];
        let (a, hash) = l.book("Readmax/A.pdf", &bytes);
        let (b, _) = l.book("Readmax/B.pdf", &bytes);
        let (c, _) = l.book("Readmax/C.pdf", &twin(&bytes));
        let out = keep_one(&l.store, &DISK, &hash, &a, 9).unwrap();
        assert_eq!((out.deleted, out.differ), (0, true));
        assert!([a, b, c].iter().all(|p| Path::new(p).is_file()));
    }

    #[test]
    fn a_file_that_is_not_the_books_cannot_be_the_one_to_keep() {
        let l = lib();
        let (a, hash) = l.book("Readmax/A.pdf", b"a");
        let other = l.file("Readmax/other.pdf", b"a");
        assert!(keep_one(&l.store, &DISK, &hash, &other, 9).is_err());
        assert!(Path::new(&a).is_file());
    }

    #[test]
    fn a_failed_add_is_listed_until_it_works() {
        let l = lib();
        let gone = l.tmp.path().join("gone.epub").display().to_string();
        let error = Error::Internal("no access".into());
        track_add(&l.store, &gone, Some(&error), 1).unwrap();
        track_add(&l.store, "C:/notes.txt", Some(&error), 1).unwrap();
        let listed = l.store.lock().unwrap().failures().unwrap();
        assert_eq!(listed.len(), 1);
        assert_eq!(
            (listed[0].name.as_str(), listed[0].message.as_str()),
            ("gone.epub", "no access")
        );
        track_add(&l.store, &gone, None, 2).unwrap();
        assert!(l.store.lock().unwrap().failures().unwrap().is_empty());
    }
}
