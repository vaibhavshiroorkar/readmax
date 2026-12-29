//! Opening books and remembering where the reader is in them.

pub mod commands;
#[cfg(desktop)]
pub mod drop;
pub mod formats;
pub(crate) mod hash;
pub mod incoming;
pub(crate) mod models;

pub use formats::BOOK_FORMATS;

use std::sync::Mutex;
use tauri::{App, Manager};

/// Opens (or creates) the book database in the app data folder.
pub fn setup(app: &mut App) -> Result<(), Box<dyn std::error::Error>> {
    let dir = app.path().app_data_dir()?;
    std::fs::create_dir_all(&dir)?;
    let store = crate::store::Store::open(&dir.join("readmax.db"))?;
    app.manage(Mutex::new(store));
    Ok(())
}
