//! `content://` access on Android, through the Kotlin library plugin.

use super::source::{ContentFiles, Entry, Listing};
use std::fs::File;
use std::io;
use std::os::fd::FromRawFd;
use tauri::AppHandle;
use tauri_plugin_library::LibraryExt;

pub struct AndroidFiles(pub AppHandle);

/// The plugin rejects a missing file with a "not found:" prefix; anything
/// else (a revoked grant, an ejected SD card) stays a plain error.
fn to_io(e: tauri_plugin_library::Error) -> io::Error {
    let message = e.to_string();
    let kind = if message.contains("not found:") {
        io::ErrorKind::NotFound
    } else {
        io::ErrorKind::Other
    };
    io::Error::new(kind, message)
}

impl ContentFiles for AndroidFiles {
    fn list(&self, dir: &str) -> io::Result<Listing> {
        let listing = self.0.library().list_dir(dir).map_err(to_io)?;
        Ok(Listing {
            entries: listing
                .entries
                .into_iter()
                .map(|e| Entry {
                    name: e.name,
                    is_dir: e.is_dir,
                    size: e.size,
                    mtime: e.mtime,
                    id: e.uri,
                })
                .collect(),
            errors: Vec::new(),
        })
    }

    fn stat(&self, file: &str) -> io::Result<Entry> {
        let e = self.0.library().stat_file(file).map_err(to_io)?;
        Ok(Entry {
            name: e.name,
            is_dir: e.is_dir,
            size: e.size,
            mtime: e.mtime,
            id: e.uri,
        })
    }

    fn open(&self, file: &str) -> io::Result<File> {
        let fd = self.0.library().open_file(file).map_err(to_io)?.fd;
        // SAFETY: Kotlin detached this descriptor from its ParcelFileDescriptor
        // for us, so nothing else owns or closes it.
        Ok(unsafe { File::from_raw_fd(fd) })
    }
}
