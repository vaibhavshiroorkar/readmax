//! Book sync and the main folder (docs/superpowers/specs/
//! 2026-12-15-book-sync-design.md). The page decides what moves, as for
//! reading positions; Rust moves the bytes, because a 500 MB book must not
//! pass through the WebView. Windows transfers with reqwest (desktop.rs),
//! Android with Kotlin (DriveTransfer.kt).

pub mod commands;
#[cfg(desktop)]
mod desktop;
#[cfg(all(test, desktop))]
mod fake_drive_tests;
mod place;
pub mod protocol;
// Only Android has the upload job.
#[cfg_attr(not(mobile), allow(dead_code))]
pub mod queue;
#[cfg(all(test, desktop))]
mod real_drive_tests;

use serde::{Deserialize, Serialize};

/// One upload, as the transfer code needs it. Built in Rust from the store,
/// never from a path the page sends.
#[derive(Debug, Clone)]
pub struct UploadArgs {
    pub token: String,
    pub path: String,
    pub size: u64,
    pub name: String,
    /// The Readmax folder's id in Drive.
    pub parent: String,
    pub hash: String,
    /// Where the resumable session is kept between runs.
    pub session_file: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Uploaded {
    pub id: String,
    pub md5: String,
}

#[derive(Debug, Clone)]
pub struct DownloadArgs {
    pub token: String,
    pub file_id: String,
    pub size: u64,
    /// The partial download, in the app cache.
    pub part: String,
}
