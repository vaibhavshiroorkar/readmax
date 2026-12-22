//! Windows: the site shows in a child web view of the main window. It loads
//! untrusted pages, so it gets nothing from Readmax: Tauri refuses commands
//! from remote origins (verified in the 2026-12-14 spike), and this module
//! only moves its book downloads into the library folder.

use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde::Serialize;

use tauri::webview::{DownloadEvent, NewWindowResponse, PageLoadEvent, WebviewBuilder};
use tauri::{
    AppHandle, Emitter, EventTarget, LogicalPosition, LogicalSize, Manager, Runtime, Url, Webview,
    WebviewUrl,
};

use super::{Bounds, name};
use crate::books::models::BookEntry;
use crate::error::{Error, Result};
use crate::library::LibraryState;
use crate::library::problems::commands::finish_download;
use crate::library::worker::Job;

const LABEL: &str = "internet";

/// `internet-page`: the site moved to a new address or retitled its page.
#[derive(Debug, Clone, Serialize)]
struct PageNote {
    url: Option<String>,
    title: Option<String>,
}

/// `internet-download`: what happened to a download, for the page's note.
#[derive(Debug, Clone, Serialize)]
struct DownloadNote {
    /// saving, saved, already (in the library, so not kept), failed, refused
    /// (not a book) or noFolder.
    state: &'static str,
    name: String,
    /// The library's own book, with `already`.
    book: Option<BookEntry>,
}

impl DownloadNote {
    fn note(state: &'static str, name: String) -> Self {
        Self {
            state,
            name,
            book: None,
        }
    }
    fn saving(name: String) -> Self {
        Self::note("saving", name)
    }
    fn saved(name: String) -> Self {
        Self::note("saved", name)
    }
    fn already(name: String, book: BookEntry) -> Self {
        Self {
            book: Some(book),
            ..Self::note("already", name)
        }
    }
    fn failed(name: String) -> Self {
        Self::note("failed", name)
    }
    fn refused(name: String) -> Self {
        Self::note("refused", name)
    }
    fn no_folder() -> Self {
        Self::note("noFolder", String::new())
    }
}

/// The library folder this session's downloads go to, and the links Readmax
/// refused: WebView2 reports a cancelled download as a failed one.
#[derive(Default)]
pub struct Internet {
    folder: Mutex<Option<(i64, PathBuf)>>,
    refused: Mutex<HashSet<String>>,
}

impl Internet {
    fn folder(&self) -> Option<(i64, PathBuf)> {
        self.folder.lock().ok().and_then(|f| f.clone())
    }

    fn refuse(&self, url: &str) {
        if let Ok(mut refused) = self.refused.lock() {
            refused.insert(url.to_string());
        }
    }

    /// What to tell the page when a download ends; nothing for one Readmax
    /// refused, which already said why.
    fn finished_note(&self, url: &str, path: Option<&Path>, success: bool) -> Option<DownloadNote> {
        let was_refused = self.refused.lock().is_ok_and(|mut r| r.remove(url));
        if was_refused && !success {
            return None;
        }
        let name = path.map(file_name).unwrap_or_default();
        Some(if success {
            DownloadNote::saved(name)
        } else {
            DownloadNote::failed(name)
        })
    }
}

/// Where a download goes: a free name in `dir`, or None when it is not a
/// book. `suggested` is WebView2's own pick, normally in `Downloads`; only
/// its file name is used.
pub fn target(dir: &Path, suggested: &Path, url: &str) -> Option<PathBuf> {
    let suggested = suggested.file_name()?.to_string_lossy();
    let name = name::book_file_name(&suggested, None, url)?;
    Some(crate::catalog::free_path(dir, &name))
}

fn is_web(url: &Url) -> bool {
    matches!(url.scheme(), "http" | "https") || url.as_str() == "about:blank"
}

/// Only to the app's own page: the site must not hear about its downloads.
fn tell<R: Runtime, S: Serialize + Clone>(app: &AppHandle<R>, event: &str, payload: S) {
    if let Err(e) = app.emit_to(EventTarget::webview("main"), event, payload) {
        log::warn!("INTERNET could not tell the page {event}: {e}");
    }
}

fn webview<R: Runtime>(app: &AppHandle<R>) -> Option<Webview<R>> {
    app.get_webview(LABEL)
}

fn existing<R: Runtime>(app: &AppHandle<R>) -> Result<Webview<R>> {
    webview(app).ok_or_else(|| Error::Internal("no site is open".into()))
}

fn failed(context: &str, e: impl std::fmt::Display) -> Error {
    Error::Internal(format!("{context}: {e}"))
}

pub fn open(
    app: &AppHandle,
    url: Url,
    folder: Option<(i64, PathBuf)>,
    bounds: Bounds,
) -> Result<()> {
    *app.state::<Internet>()
        .folder
        .lock()
        .map_err(|_| Error::Internal("internet lock poisoned".into()))? = folder;
    if let Some(view) = webview(app) {
        view.navigate(url).map_err(|e| failed("open site", e))?;
        set_bounds(app, bounds)?;
        return view.show().map_err(|e| failed("show site", e));
    }
    let window = app
        .get_window("main")
        .ok_or_else(|| Error::Internal("no main window".into()))?;
    let navigator = app.clone();
    let builder = WebviewBuilder::new(LABEL, WebviewUrl::External(url))
        .on_navigation(is_web)
        // A link that opens a new window opens here instead.
        .on_new_window(move |url, _| {
            if is_web(&url) {
                let app = navigator.clone();
                tauri::async_runtime::spawn(async move {
                    if let Some(view) = webview(&app)
                        && let Err(e) = view.navigate(url)
                    {
                        log::warn!("INTERNET new window: {e}");
                    }
                });
            }
            NewWindowResponse::Deny
        })
        .on_page_load(|view, load| {
            if load.event() == PageLoadEvent::Started {
                let note = PageNote {
                    url: Some(load.url().to_string()),
                    title: None,
                };
                tell(view.app_handle(), "internet-page", note);
            }
        })
        .on_document_title_changed(|view, title| {
            let note = PageNote {
                url: None,
                title: Some(title),
            };
            tell(view.app_handle(), "internet-page", note);
        })
        .on_download(|view, event| on_download(view.app_handle(), event));
    window
        .add_child(builder, position(&bounds), size(&bounds))
        .map_err(|e| failed("open site", e))?;
    Ok(())
}

/// True lets WebView2 go on with the download.
fn on_download(app: &AppHandle, event: DownloadEvent<'_>) -> bool {
    let folder = app.state::<Internet>().folder();
    match event {
        DownloadEvent::Requested { url, destination } => {
            let Some((_, dir)) = folder else {
                tell(app, "internet-download", DownloadNote::no_folder());
                return false;
            };
            let Some(path) = target(&dir, destination, url.as_str()) else {
                let suggested = destination
                    .file_name()
                    .map(|n| n.to_string_lossy().into_owned())
                    .unwrap_or_default();
                log::info!("INTERNET refused {suggested} from {url}");
                app.state::<Internet>().refuse(url.as_str());
                tell(app, "internet-download", DownloadNote::refused(suggested));
                return false;
            };
            log::info!("INTERNET saving {} from {url}", path.display());
            tell(
                app,
                "internet-download",
                DownloadNote::saving(file_name(&path)),
            );
            *destination = path;
            true
        }
        DownloadEvent::Finished { url, path, success } => {
            let internet = app.state::<Internet>();
            let Some(note) = internet.finished_note(url.as_str(), path.as_deref(), success) else {
                return true;
            };
            if !success {
                log::warn!("INTERNET download failed: {url}");
                tell(app, "internet-download", note);
                return true;
            }
            log::info!("INTERNET saved {} from {url}", note.name);
            match (folder, path) {
                (Some((id, _)), Some(path)) => settle(app, id, path, note),
                (folder, _) => {
                    log::warn!("INTERNET no path for {}, so it was not checked", note.name);
                    if let Some((id, _)) = folder
                        && let Err(e) = app.state::<LibraryState>().worker.queue(Job::Folder(id))
                    {
                        log::warn!("INTERNET rescan after download: {e}");
                    }
                    tell(app, "internet-download", note);
                }
            }
            true
        }
        _ => true,
    }
}

/// Drops the download when the library has the book, then tells the page.
fn settle(app: &AppHandle, folder_id: i64, path: PathBuf, note: DownloadNote) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let saved = path.display().to_string();
        let note = match finish_download(&app, folder_id, saved).await {
            Ok(Some(book)) => DownloadNote::already(note.name, book),
            Ok(None) => note,
            Err(e) => {
                log::warn!("INTERNET rescan after download: {e}");
                note
            }
        };
        tell(&app, "internet-download", note);
    });
}

fn file_name(path: &Path) -> String {
    path.file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_default()
}

fn position(b: &Bounds) -> LogicalPosition<f64> {
    LogicalPosition::new(b.x, b.y)
}

fn size(b: &Bounds) -> LogicalSize<f64> {
    LogicalSize::new(b.width.max(1.0), b.height.max(1.0))
}

pub fn set_bounds<R: Runtime>(app: &AppHandle<R>, bounds: Bounds) -> Result<()> {
    let view = existing(app)?;
    view.set_position(position(&bounds))
        .and_then(|_| view.set_size(size(&bounds)))
        .map_err(|e| failed("place site", e))
}

pub fn set_visible<R: Runtime>(app: &AppHandle<R>, visible: bool) -> Result<()> {
    let Some(view) = webview(app) else {
        return Ok(());
    };
    if visible { view.show() } else { view.hide() }.map_err(|e| failed("show site", e))
}

/// Windows cannot ask the web view whether there is a page to go back to,
/// so this always answers true.
pub fn back<R: Runtime>(app: &AppHandle<R>) -> Result<bool> {
    existing(app)?
        .eval("history.back()")
        .map_err(|e| failed("back", e))?;
    Ok(true)
}

pub fn reload<R: Runtime>(app: &AppHandle<R>) -> Result<()> {
    existing(app)?.reload().map_err(|e| failed("reload", e))
}

pub fn in_browser<R: Runtime>(app: &AppHandle<R>) -> Result<()> {
    let url = existing(app)?
        .url()
        .map_err(|e| failed("site address", e))?;
    if !matches!(url.scheme(), "http" | "https") {
        return Err(Error::Internal(format!("not a web page: {url}")));
    }
    tauri_plugin_opener::open_url(url.as_str(), None::<&str>)
        .map_err(|e| failed("could not open the browser", e))
}

pub fn close<R: Runtime>(app: &AppHandle<R>) -> Result<()> {
    match webview(app) {
        Some(view) => view.close().map_err(|e| failed("close site", e)),
        None => Ok(()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn puts_books_in_the_folder_under_a_free_name() {
        let dir = tempfile::tempdir().unwrap();
        let suggested = Path::new(r"C:\Users\someone\Downloads\pg11.epub");
        let url = "https://www.gutenberg.org/cache/epub/11/pg11.epub";
        assert_eq!(
            target(dir.path(), suggested, url),
            Some(dir.path().join("pg11.epub"))
        );
        std::fs::write(dir.path().join("pg11.epub"), b"x").unwrap();
        assert_eq!(
            target(dir.path(), suggested, url),
            Some(dir.path().join("pg11 (2).epub"))
        );
    }

    #[test]
    fn a_refused_download_ends_without_a_second_note() {
        let internet = Internet::default();
        let url = "https://x/pg11-h.zip";
        internet.refuse(url);
        assert!(internet.finished_note(url, None, false).is_none());
        // Only once: a later failure of the same link is a real one.
        assert_eq!(
            internet.finished_note(url, None, false).map(|n| n.state),
            Some("failed")
        );
    }

    #[test]
    fn a_finished_download_says_saved_or_failed() {
        let internet = Internet::default();
        let path = Path::new(r"C:\lib\pg11.epub");
        let saved = internet
            .finished_note("https://x/a", Some(path), true)
            .unwrap();
        assert_eq!((saved.state, saved.name.as_str()), ("saved", "pg11.epub"));
        let failed = internet.finished_note("https://x/b", None, false).unwrap();
        assert_eq!(failed.state, "failed");
    }

    #[test]
    fn refuses_what_is_not_a_book() {
        let dir = tempfile::tempdir().unwrap();
        let suggested = Path::new(r"C:\Users\someone\Downloads\setup.exe");
        assert_eq!(target(dir.path(), suggested, "https://x/setup.exe"), None);
    }
}
