//! One background thread runs scans, one at a time, so two scans never race
//! on the same files. Requests that pile up while a scan runs are merged.
//! The page hears about it through two events:
//! - `library:progress` {folderId, done, total} while a folder scans;
//! - `library:scanned` {folderId, report?, error?} when it ends.

use super::models::Folder;
use super::rules::Rules;
use super::scan::{self, ImportReport};
use crate::books::commands::{SharedStore, now_ms};
use crate::error::{Error, Result};
use serde::Serialize;
use std::collections::BTreeSet;
use std::path::PathBuf;
use std::sync::mpsc::{Receiver, Sender, channel};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager};

pub const RULES_KEY: &str = "rules";

#[derive(Debug, Clone, Copy)]
pub enum Job {
    Folder(i64),
    All,
}

#[derive(Clone)]
pub struct Worker {
    tx: Sender<Job>,
}

impl Worker {
    pub fn start(app: AppHandle, covers_dir: PathBuf) -> Self {
        let (tx, rx) = channel();
        std::thread::Builder::new()
            .name("library-scan".into())
            .spawn(move || run(app, covers_dir, rx))
            .expect("start the library scan thread");
        Self { tx }
    }

    pub fn queue(&self, job: Job) -> Result<()> {
        self.tx
            .send(job)
            .map_err(|_| Error::Internal("the library scan thread stopped".into()))
    }
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct Progress {
    folder_id: i64,
    done: usize,
    total: usize,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct Scanned {
    folder_id: i64,
    report: Option<ImportReport>,
    error: Option<String>,
}

pub fn load_rules(store: &crate::store::Store) -> Result<Rules> {
    match store.setting(RULES_KEY)? {
        None => Ok(Rules::default()),
        Some(json) => serde_json::from_str(&json)
            .map_err(|e| Error::Internal(format!("saved rules are unreadable: {e}"))),
    }
}

fn run(app: AppHandle, covers_dir: PathBuf, rx: Receiver<Job>) {
    if let Err(error) = check_cover_cache(&app, &covers_dir) {
        log::warn!("Could not check the cover cache: {error}");
    }
    while let Ok(first) = rx.recv() {
        // Merge everything queued meanwhile into one set of folders.
        let mut jobs = vec![first];
        jobs.extend(rx.try_iter());
        let folders = match folders_for(&app, &jobs) {
            Ok(f) => f,
            Err(e) => {
                log::error!("library scan: {e}");
                continue;
            }
        };
        if jobs.iter().any(|j| matches!(j, Job::All)) {
            fill_loose(&app, &covers_dir);
        }
        for folder in folders {
            let result = scan_one(&app, &covers_dir, &folder);
            if let Err(e) = &result {
                log::error!("library scan of {}: {e}", folder.path);
            }
            let (report, error) = match result {
                Ok(r) => (Some(r), None),
                Err(e) => (None, Some(e.to_string())),
            };
            let _ = app.emit(
                "library:scanned",
                Scanned {
                    folder_id: folder.id,
                    report,
                    error,
                },
            );
        }
    }
}

/// Android and Windows can clear app caches between launches.
fn check_cover_cache(app: &AppHandle, dir: &std::path::Path) -> Result<()> {
    let store = app.state::<SharedStore>();
    let cached = crate::books::commands::lock(&store)?.cached_covers()?;
    for (hash, version) in cached {
        if !super::covers::path(dir, &hash).is_file() {
            crate::books::commands::lock(&store)?.reset_cached_cover(&hash, version)?;
        }
    }
    Ok(())
}

/// Books opened on their own get no folder scan, so their metadata and
/// covers are read here. Folder id 0 tells the page to reload its books.
fn fill_loose(app: &AppHandle, covers_dir: &std::path::Path) {
    let store = app.state::<SharedStore>();
    match scan::fill_loose_books(&store, covers_dir, now_ms()) {
        Ok((0, _)) => {}
        Ok((count, problems)) => {
            for p in problems {
                log::warn!("{p}");
            }
            log::info!("read metadata for {count} books opened on their own");
            let _ = app.emit(
                "library:scanned",
                Scanned {
                    folder_id: 0,
                    report: None,
                    error: None,
                },
            );
        }
        Err(e) => log::error!("reading books opened on their own: {e}"),
    }
}

fn folders_for(app: &AppHandle, jobs: &[Job]) -> Result<Vec<Folder>> {
    let store = app.state::<SharedStore>();
    let s = store
        .lock()
        .map_err(|_| Error::Internal("book store lock poisoned".into()))?;
    let all = s.folders()?;
    if jobs.iter().any(|j| matches!(j, Job::All)) {
        return Ok(all);
    }
    let ids: BTreeSet<i64> = jobs
        .iter()
        .filter_map(|j| match j {
            Job::Folder(id) => Some(*id),
            Job::All => None,
        })
        .collect();
    // A folder removed since the request is simply not scanned.
    Ok(all.into_iter().filter(|f| ids.contains(&f.id)).collect())
}

fn scan_one(
    app: &AppHandle,
    covers_dir: &std::path::Path,
    folder: &Folder,
) -> Result<ImportReport> {
    let store = app.state::<SharedStore>();
    let rules = {
        let s = store
            .lock()
            .map_err(|_| Error::Internal("book store lock poisoned".into()))?;
        load_rules(&s)?
    };
    let mut last = Instant::now() - Duration::from_secs(1);
    scan::import(
        &store,
        folder,
        &rules,
        covers_dir,
        now_ms(),
        |done, total| {
            // A few updates a second is plenty for a progress bar.
            if done == total || last.elapsed() >= Duration::from_millis(150) {
                last = Instant::now();
                let _ = app.emit(
                    "library:progress",
                    Progress {
                        folder_id: folder.id,
                        done,
                        total,
                    },
                );
            }
        },
    )
}
