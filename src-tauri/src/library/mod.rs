//! The library: watched folders, scanning with exclude rules, metadata, covers,
//! series, shelves and tags.

#[cfg(target_os = "android")]
mod android_files;
pub mod commands;
pub mod my_files;
pub mod problems;
pub mod same;
#[cfg(desktop)]
mod watch;
pub mod worker;

pub use readmax_core::library::{actions, covers, models, problem_list, rules, scan, source};

use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{App, Manager};
use worker::{Job, Worker};

pub struct LibraryState {
    pub worker: Worker,
    pub covers_dir: PathBuf,
    pub custom_covers_dir: PathBuf,
    /// The folder the user picked and is previewing, until they confirm.
    pub picked: Mutex<Option<String>>,
    #[cfg(desktop)]
    watcher: watch::Watcher,
}

impl LibraryState {
    pub fn covers<T>(&self, f: impl FnOnce(&actions::Covers) -> T) -> T {
        f(&actions::Covers {
            cached: &covers::CoverDir(&self.covers_dir),
            custom: &covers::CoverDir(&self.custom_covers_dir),
        })
    }

    pub fn watch(&self, folders: &[models::Folder]) {
        #[cfg(desktop)]
        self.watcher.watch(folders, &self.worker);
        #[cfg(not(desktop))]
        let _ = folders;
    }
}

/// Starts the scan thread and folder watch, and rescans every folder to catch
/// changes made while the app was closed. Needs the book store managed first.
pub fn setup(app: &mut App) -> Result<(), Box<dyn std::error::Error>> {
    #[cfg(target_os = "android")]
    source::install(Box::new(android_files::AndroidFiles(app.handle().clone())));
    let covers_dir = app.path().app_cache_dir()?.join("covers");
    let custom_covers_dir = app.path().app_data_dir()?.join("custom-covers");
    std::fs::create_dir_all(&covers_dir)?;
    std::fs::create_dir_all(&custom_covers_dir)?;
    let worker = Worker::start(app.handle().clone(), covers_dir.clone());
    let state = LibraryState {
        worker: worker.clone(),
        covers_dir,
        custom_covers_dir,
        picked: Mutex::new(None),
        #[cfg(desktop)]
        watcher: watch::Watcher::new(),
    };
    let folders = app
        .state::<crate::books::commands::SharedStore>()
        .lock()
        .map_err(|_| "book store lock poisoned")?
        .folders()?;
    state.watch(&folders);
    app.manage(state);
    worker.queue(Job::All)?;
    Ok(())
}
