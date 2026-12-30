//! Putting a file into the main folder: a plain copy on Windows, a document
//! created through the folder's grant on Android.

use crate::error::{Error, Result};
use crate::library::models::Folder;
#[cfg(desktop)]
use readmax_core::books::free_name;
#[cfg(desktop)]
use std::path::Path;
use tauri::AppHandle;

/// Puts `from` (a path, or a content URI on Android) into `main` as `name`,
/// or the next free name. `move_it`: `from` is Readmax's own temporary file.
/// Returns the name it got.
pub fn place(
    app: &AppHandle,
    main: &Folder,
    from: &str,
    name: &str,
    move_it: bool,
) -> Result<String> {
    #[cfg(desktop)]
    {
        let _ = app;
        place_desktop(Path::new(&main.path), Path::new(from), name, move_it)
    }
    #[cfg(mobile)]
    {
        use tauri_plugin_library::{CopyIntoTreeArgs, LibraryExt};
        let saved = app
            .library()
            .copy_into_tree(CopyIntoTreeArgs {
                from: from.to_string(),
                tree: main.path.clone(),
                name: name.to_string(),
            })
            .map_err(|e| Error::Internal(format!("saving {name} to the main folder: {e}")))?;
        if move_it && let Err(e) = std::fs::remove_file(from) {
            log::warn!("BOOKSYNC could not remove the temporary file {from}: {e}");
        }
        Ok(saved.name)
    }
}

#[cfg(desktop)]
fn place_desktop(dir: &Path, from: &Path, name: &str, move_it: bool) -> Result<String> {
    if !dir.is_dir() {
        return Err(Error::Internal(format!(
            "the main folder {} is not there",
            dir.display()
        )));
    }
    let name = free_name(name, |n| dir.join(n).exists());
    let dest = dir.join(&name);
    // A rename fails across drives (the cache is on C:, the folder may not be).
    if !(move_it && std::fs::rename(from, &dest).is_ok()) {
        std::fs::copy(from, &dest)?;
        if move_it {
            std::fs::remove_file(from)?;
        }
    }
    Ok(name)
}

/// Removes a file sync had downloaded, after a delete on another device.
pub fn remove(app: &AppHandle, path: &str) -> Result<()> {
    #[cfg(desktop)]
    {
        let _ = app;
        match std::fs::remove_file(path) {
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e.into()),
            _ => Ok(()),
        }
    }
    #[cfg(mobile)]
    {
        use tauri_plugin_library::{LibraryExt, UriArgs};
        app.library()
            .delete_document(UriArgs { uri: path.into() })
            .map_err(|e| Error::Internal(format!("removing {path}: {e}")))
    }
}

#[cfg(all(test, desktop))]
mod tests {
    use super::*;

    #[test]
    fn a_copy_takes_the_next_free_name_and_keeps_the_source() {
        let root = std::env::temp_dir().join(format!("readmax-place-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        let dir = root.join("main");
        std::fs::create_dir_all(&dir).unwrap();
        let src = root.join("Dune.epub");
        std::fs::write(&src, b"book").unwrap();
        std::fs::write(dir.join("Dune.epub"), b"other").unwrap();

        let got = place_desktop(&dir, &src, "Dune.epub", false).unwrap();
        assert_eq!(got, "Dune (2).epub");
        assert!(src.exists());
        assert_eq!(std::fs::read(dir.join(&got)).unwrap(), b"book");

        let moved = place_desktop(&dir, &src, "Dune.epub", true).unwrap();
        assert_eq!(moved, "Dune (3).epub");
        assert!(!src.exists());
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn a_missing_main_folder_is_an_error() {
        let src = std::env::temp_dir().join("readmax-place-none.epub");
        assert!(place_desktop(Path::new("Z:/no/such/dir"), &src, "x.epub", false).is_err());
    }
}
