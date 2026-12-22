//! Books opened from outside Readmax: "Open with" in File Explorer, a
//! double-click on a book, or Android's open and share sheets.
//!
//! Where a book comes from is not trusted. On Windows any program can start
//! Readmax with any argument; on Android any app can send any URI. So Rust
//! takes the sources itself (the command line, or the Kotlin plugin), keeps
//! only book files it can read, and only reads them. The page asks for
//! "what came in" and never names a path.

#[cfg(desktop)]
use super::BOOK_FORMATS;
#[cfg(desktop)]
use crate::library::source::format_of;
#[cfg(desktop)]
use std::path::{Path, PathBuf};
use std::sync::Mutex;

/// Tells the page that books are waiting (desktop; Android uses the
/// plugin's `incoming` event).
#[cfg(desktop)]
pub const ARRIVED: &str = "books:incoming";

/// Sources Rust took in and the page has not opened yet.
#[derive(Default)]
pub struct Incoming(Mutex<Vec<String>>);

impl Incoming {
    /// Desktop only: Android keeps its queue in the Kotlin plugin.
    #[cfg(desktop)]
    pub fn push(&self, sources: Vec<String>) {
        match self.0.lock() {
            Ok(mut q) => q.extend(sources),
            Err(_) => log::error!("INCOMING_LOCK_POISONED: dropped {} books", sources.len()),
        }
    }

    pub fn take(&self) -> Vec<String> {
        match self.0.lock() {
            Ok(mut q) => std::mem::take(&mut *q),
            Err(_) => {
                log::error!("INCOMING_LOCK_POISONED: nothing to open");
                Vec::new()
            }
        }
    }
}

#[cfg(desktop)]
fn is_book_name(name: &str) -> bool {
    BOOK_FORMATS.contains(&format_of(name).as_str())
}

/// The book paths in a command line: `args[0]` is the program. Flags and
/// URLs are left out; a relative path is taken from `cwd`, the folder the
/// second launch ran in. Existence is checked when the book opens.
#[cfg(desktop)]
pub fn book_args(args: &[String], cwd: &Path) -> Vec<PathBuf> {
    args.iter()
        .skip(1)
        .filter(|a| !a.starts_with('-') && !a.contains("://"))
        .filter(|a| is_book_name(a))
        .map(|a| cwd.join(a))
        .collect()
}

/// Whether an Android URI may be opened. Only `content://`: a `file://`
/// URI would make Readmax read a path with its own rights. And never one of
/// Readmax's own providers (its authority starts with the app id), or
/// another app could make Readmax copy its private files into the library.
pub fn uri_ok(uri: &str, app_id: &str) -> bool {
    let Some(rest) = uri.strip_prefix("content://") else {
        return false;
    };
    let authority = rest.split('/').next().unwrap_or_default();
    !authority.is_empty() && authority != app_id && !authority.starts_with(&format!("{app_id}."))
}

/// Takes the books on Readmax's own command line (desktop) and makes the
/// queue the page reads from.
pub fn setup(app: &tauri::App) {
    use tauri::Manager;
    let queue = Incoming::default();
    #[cfg(desktop)]
    {
        let args: Vec<String> = std::env::args().collect();
        let cwd = std::env::current_dir().unwrap_or_default();
        queue.push(paths_of(&args, &cwd));
    }
    app.manage(queue);
}

#[cfg(desktop)]
fn paths_of(args: &[String], cwd: &Path) -> Vec<String> {
    let found: Vec<String> = book_args(args, cwd)
        .iter()
        .map(|p| p.display().to_string())
        .collect();
    if !found.is_empty() {
        log::info!("INCOMING {} books on the command line", found.len());
    }
    found
}

/// A second launch (Open with while Readmax runs) handed over its command
/// line: queue its books and tell the page.
#[cfg(desktop)]
pub fn hand_over(app: &tauri::AppHandle, args: &[String], cwd: &str) {
    use tauri::{Emitter, Manager};
    let found = paths_of(args, Path::new(cwd));
    if found.is_empty() {
        return;
    }
    app.state::<Incoming>().push(found);
    if let Err(e) = app.emit(ARRIVED, ()) {
        log::error!("INCOMING_EMIT_FAILED: {e}");
    }
}

pub mod commands {
    use super::{Incoming, uri_ok};
    use crate::books::commands::{SharedStore, add_single, blocking, file_info, lock, track_add};
    use crate::books::models::BookEntry;
    use crate::error::{Error, Result};
    use crate::library::problems::{self, Adding};
    use crate::library::same::library_copy;
    use crate::library::source;
    use serde::Serialize;
    use std::path::Path;
    use tauri::{AppHandle, Manager};

    #[derive(Serialize)]
    #[serde(rename_all = "camelCase")]
    pub struct Opened {
        book: BookEntry,
        /// A copy sits in a library folder, so there is nothing to add.
        in_library: bool,
    }

    #[derive(Serialize, Default)]
    pub struct IncomingBooks {
        opened: Vec<Opened>,
        /// Names, or the source when no name could be read.
        failed: Vec<String>,
    }

    /// Android: the URIs the open and share sheets sent since the last call.
    #[cfg(mobile)]
    async fn plugin_sources(app: &AppHandle) -> Result<Vec<String>> {
        use tauri_plugin_library::LibraryExt;
        let app = app.clone();
        blocking(move || {
            app.library()
                .take_incoming()
                .map(|p| p.uris)
                .map_err(|e| Error::Internal(format!("incoming books: {e}")))
        })
        .await
    }

    #[cfg(desktop)]
    async fn plugin_sources(_app: &AppHandle) -> Result<Vec<String>> {
        Ok(Vec::new())
    }

    fn short_name(src: &str) -> String {
        source::stat(src)
            .map(|e| e.name)
            .ok()
            .filter(|n| !n.is_empty())
            .or_else(|| {
                Path::new(src)
                    .file_name()
                    .map(|n| n.to_string_lossy().into_owned())
            })
            .unwrap_or_else(|| src.to_owned())
    }

    async fn open_one(app: &AppHandle, src: String) -> Result<Opened> {
        if source::is_content(&src) && !uri_ok(&src, &app.config().identifier) {
            return Err(Error::Internal(format!("refused to open {src}")));
        }
        let checked = src.clone();
        blocking(move || file_info(Path::new(&checked)).map(|_| ())).await?;
        let book = add_single(app.clone(), src.clone()).await?;
        let (handle, hash) = (app.clone(), book.hash.clone());
        let in_library = blocking(move || {
            let store = handle.state::<SharedStore>();
            Ok(library_copy(store.inner(), &hash, &src)?.is_some())
        })
        .await?;
        Ok(Opened { book, in_library })
    }

    /// Opens every book that came in since the last call: adds each one as
    /// Open a file does, without the copy into the main folder.
    #[tauri::command]
    pub async fn open_incoming(app: AppHandle) -> Result<IncomingBooks> {
        let mut sources = app.state::<Incoming>().take();
        sources.extend(plugin_sources(&app).await?);
        let mut out = IncomingBooks::default();
        for src in sources {
            let result = open_one(&app, src.clone()).await;
            track_add(&app, &src, result.as_ref().err());
            match result {
                Ok(opened) => out.opened.push(opened),
                Err(e) => {
                    log::error!("INCOMING_OPEN_FAILED {src}: {e}");
                    out.failed.push(short_name(&src));
                }
            }
        }
        log::info!(
            "INCOMING opened {}, failed {}",
            out.opened.len(),
            out.failed.len()
        );
        Ok(out)
    }

    #[derive(Serialize, Debug, PartialEq)]
    #[serde(rename_all = "camelCase")]
    pub enum Kept {
        Copied,
        AlreadyThere,
        NoMainFolder,
    }

    /// "Add to library": copies a book that came in into the main folder, so
    /// it stays readable once the sending app's access ends.
    #[tauri::command]
    pub async fn keep_incoming(hash: String, app: AppHandle) -> Result<Kept> {
        let newest = {
            let store = app.state::<SharedStore>();
            let s = lock(&store)?;
            if s.main_folder()?.is_none() {
                return Ok(Kept::NoMainFolder);
            }
            s.loose_files(&hash)?.into_iter().next()
        };
        let Some(file) = newest else {
            return Ok(Kept::AlreadyThere);
        };
        let (handle, id, path) = (app.clone(), hash.clone(), file.clone());
        let adding = blocking(move || {
            let store = handle.state::<SharedStore>();
            problems::adding(store.inner(), &id, &path)
        })
        .await?;
        if adding != Adding::Copy {
            return Ok(Kept::AlreadyThere);
        }
        let copied = crate::book_sync::commands::copy_into_main(app, hash, file).await?;
        Ok(if copied {
            Kept::Copied
        } else {
            Kept::NoMainFolder
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn args(list: &[&str]) -> Vec<String> {
        list.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn takes_book_paths_after_the_program() {
        let cwd = Path::new("C:/Users/me/Downloads");
        let got = book_args(
            &args(&["C:/Apps/readmax.exe", "C:/Books/Dune.EPUB", "comic.cbz"]),
            cwd,
        );
        assert_eq!(
            got,
            vec![PathBuf::from("C:/Books/Dune.EPUB"), cwd.join("comic.cbz")]
        );
    }

    #[test]
    fn leaves_out_the_program_flags_urls_and_other_files() {
        let got = book_args(
            &args(&[
                "readmax.epub",
                "--flag=x.epub",
                "https://example.com/a.epub",
                "notes.txt",
                "folder",
            ]),
            Path::new("C:/"),
        );
        assert!(got.is_empty(), "{got:?}");
    }

    #[test]
    fn accepts_other_apps_content_uris() {
        let id = "com.readmax.app";
        assert!(uri_ok(
            "content://com.android.providers.downloads.documents/document/msf%3A42",
            id
        ));
        assert!(uri_ok(
            "content://org.telegram.messenger.provider/media/Dune.epub",
            id
        ));
    }

    #[test]
    fn refuses_file_uris_and_readmax_own_providers() {
        let id = "com.readmax.app";
        assert!(!uri_ok("file:///data/data/com.readmax.app/readmax.db", id));
        assert!(!uri_ok("/sdcard/Download/Dune.epub", id));
        assert!(!uri_ok(
            "content://com.readmax.app.fileprovider/cache/x.epub",
            id
        ));
        assert!(!uri_ok("content://com.readmax.app/x", id));
        assert!(!uri_ok("content:///no-authority", id));
        // A different app whose id merely starts the same way is fine.
        assert!(uri_ok("content://com.readmax.application/x", id));
    }

    #[test]
    fn the_queue_hands_each_source_out_once() {
        let q = Incoming::default();
        q.push(vec!["a".into()]);
        q.push(vec!["b".into()]);
        assert_eq!(q.take(), vec!["a", "b"]);
        assert!(q.take().is_empty());
    }
}
