//! My files: the real folders behind the library, as a file manager shows
//! them (design: docs/superpowers/specs/2026-12-19-my-files-design.md).
//! All books shows books by Readmax's own labels; this shows and changes
//! where the files are on this device.

pub mod commands;
pub mod disk;
mod names;
pub mod ops;
pub mod paths;

use std::sync::Mutex;

/// The folder open in My files, if any: a book file dropped on the window
/// goes there instead of the main folder. (folder id, folder id path)
#[derive(Default)]
pub struct DropTarget(pub Mutex<Option<(i64, String)>>);
