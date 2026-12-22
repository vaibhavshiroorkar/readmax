//! Book files dropped on the window from File Explorer. Rust takes the paths
//! from the window's own drop event, so the page still never hands Rust a
//! path to read (commands.rs). Each book is added as Open a file adds one,
//! the copy into the main folder included.

use super::BOOK_FORMATS;
use super::commands::{AddResult, add_opened};
use super::models::BookEntry;
use crate::library::problems::Already;
use crate::library::source::format_of;
use serde::Serialize;
use std::path::{Path, PathBuf};
use tauri::{App, AppHandle, DragDropEvent, Emitter, Manager, WindowEvent};

/// While files hover over the window: how many are books; null once they
/// leave or drop.
pub const HOVER: &str = "files:hover";
/// After a drop: what was added and what was not.
pub const DROPPED: &str = "files:dropped";

#[derive(Debug, Default, PartialEq)]
pub(crate) struct Sorted {
    pub books: Vec<PathBuf>,
    /// Names of folders and of files Readmax does not open.
    pub skipped: Vec<String>,
}

fn name_of(p: &Path) -> String {
    p.file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_else(|| p.display().to_string())
}

/// Splits dropped paths into book files and the rest, by name and kind.
pub(crate) fn sort_dropped(paths: &[PathBuf], is_file: impl Fn(&Path) -> bool) -> Sorted {
    let mut out = Sorted::default();
    for p in paths {
        let name = name_of(p);
        if is_file(p) && BOOK_FORMATS.contains(&format_of(&name).as_str()) {
            out.books.push(p.clone());
        } else {
            out.skipped.push(name);
        }
    }
    out
}

#[derive(Serialize, Clone)]
struct Hover {
    books: Option<usize>,
}

#[derive(Serialize, Clone, Default)]
struct Dropped {
    added: Vec<BookEntry>,
    /// Copied into the folder open in My files; the rescan adds the books.
    copied: Vec<String>,
    /// Books already in the library, so not copied.
    already: Vec<Already>,
    skipped: Vec<String>,
    failed: Vec<String>,
}

/// The folder open in My files, if a drop should go there.
fn drop_target(app: &AppHandle) -> Option<(i64, String)> {
    let target = app.try_state::<crate::library::my_files::DropTarget>()?;
    target.0.lock().ok()?.clone()
}

/// A drop on My files: copy the books into the open folder.
async fn copy_all(
    app: &AppHandle,
    (folder_id, dir): (i64, String),
    books: Vec<PathBuf>,
    out: &mut Dropped,
) {
    let sources = books.iter().map(|p| p.display().to_string()).collect();
    match crate::library::my_files::commands::copy_in(app.clone(), folder_id, dir, sources).await {
        Ok(added) => {
            out.copied = added.added;
            out.already = added.already;
            out.failed.extend(added.skipped);
        }
        Err(e) => {
            log::error!("DROP_COPY_FAILED: {e}");
            out.failed.extend(books.iter().map(|p| name_of(p)));
        }
    }
}

fn hover(app: &AppHandle, books: Option<usize>) {
    if let Err(e) = app.emit(HOVER, Hover { books }) {
        log::error!("DROP_EMIT_FAILED {HOVER}: {e}");
    }
}

async fn add_all(app: AppHandle, paths: Vec<PathBuf>) {
    let sorted = sort_dropped(&paths, Path::is_file);
    let mut out = Dropped {
        skipped: sorted.skipped,
        ..Dropped::default()
    };
    if let Some(target) = drop_target(&app) {
        copy_all(&app, target, sorted.books, &mut out).await;
        emit_dropped(&app, out);
        return;
    }
    for path in sorted.books {
        match add_opened(app.clone(), path.display().to_string()).await {
            Ok(AddResult::Added(book)) => out.added.push(*book),
            Ok(AddResult::Already(already)) => out.already.push(already),
            Err(e) => {
                log::error!("DROP_ADD_FAILED {}: {e}", path.display());
                out.failed.push(name_of(&path));
            }
        }
    }
    emit_dropped(&app, out);
}

fn emit_dropped(app: &AppHandle, out: Dropped) {
    log::info!(
        "DROP added {}, copied {}, already {}, skipped {}, failed {}",
        out.added.len(),
        out.copied.len(),
        out.already.len(),
        out.skipped.len(),
        out.failed.len()
    );
    if let Err(e) = app.emit(DROPPED, out) {
        log::error!("DROP_EMIT_FAILED {DROPPED}: {e}");
    }
}

pub fn setup(app: &App) {
    let Some(window) = app.get_webview_window("main") else {
        log::error!("DROP_NO_MAIN_WINDOW: dropped files will not be added");
        return;
    };
    let handle = app.handle().clone();
    window.on_window_event(move |event| {
        let WindowEvent::DragDrop(drag) = event else {
            return;
        };
        match drag {
            DragDropEvent::Enter { paths, .. } => {
                let books = sort_dropped(paths, Path::is_file).books.len();
                hover(&handle, Some(books));
            }
            DragDropEvent::Leave => hover(&handle, None),
            DragDropEvent::Drop { paths, .. } => {
                hover(&handle, None);
                tauri::async_runtime::spawn(add_all(handle.clone(), paths.clone()));
            }
            _ => {}
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_book_files_and_names_the_rest() {
        let paths: Vec<PathBuf> = [
            "C:/b/One.EPUB",
            "C:/b/two.pdf",
            "C:/b/notes.txt",
            "C:/b/Comics",
        ]
        .iter()
        .map(PathBuf::from)
        .collect();
        let sorted = sort_dropped(&paths, |p| !p.ends_with("Comics"));
        assert_eq!(sorted.books, paths[..2].to_vec());
        assert_eq!(sorted.skipped, vec!["notes.txt", "Comics"]);
    }

    #[test]
    fn a_folder_named_like_a_book_is_skipped() {
        let paths = vec![PathBuf::from("C:/b/odd.epub")];
        let sorted = sort_dropped(&paths, |_| false);
        assert!(sorted.books.is_empty());
        assert_eq!(sorted.skipped, vec!["odd.epub"]);
    }
}
