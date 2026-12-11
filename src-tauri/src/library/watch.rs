//! Watches the library folders on desktop and queues a rescan of a folder when
//! files change in it. Android has no file paths to watch (the folders come
//! from the Storage Access Framework), so there M4 rescans on start instead.

use super::models::Folder;
use super::worker::{Job, Worker};
use notify_debouncer_full::notify::RecursiveMode;
use notify_debouncer_full::{DebounceEventResult, Debouncer, RecommendedCache, new_debouncer};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::Duration;

type Inner = Debouncer<notify_debouncer_full::notify::RecommendedWatcher, RecommendedCache>;

/// Bursts of changes (a copy of 200 files) become one rescan after a quiet spell.
const QUIET: Duration = Duration::from_secs(3);

pub struct Watcher {
    inner: Mutex<Option<Inner>>,
}

impl Watcher {
    pub fn new() -> Self {
        Self {
            inner: Mutex::new(None),
        }
    }

    /// Replaces the watch list. Called on start and when folders change.
    pub fn watch(&self, folders: &[Folder], worker: &Worker) {
        let roots: Arc<Vec<(i64, PathBuf)>> = Arc::new(
            folders
                .iter()
                .map(|f| (f.id, PathBuf::from(&f.path)))
                .collect(),
        );
        let worker = worker.clone();
        let handler_roots = Arc::clone(&roots);
        let debouncer = new_debouncer(QUIET, None, move |res: DebounceEventResult| match res {
            Ok(events) => {
                let mut ids: Vec<i64> = handler_roots
                    .iter()
                    .filter(|(_, root)| {
                        events
                            .iter()
                            .any(|e| e.paths.iter().any(|p| p.starts_with(root)))
                    })
                    .map(|(id, _)| *id)
                    .collect();
                ids.dedup();
                for id in ids {
                    if let Err(e) = worker.queue(Job::Folder(id)) {
                        log::error!("folder watch: {e}");
                    }
                }
            }
            Err(errors) => {
                for e in errors {
                    log::warn!("folder watch: {e}");
                }
            }
        });
        let mut debouncer = match debouncer {
            Ok(d) => d,
            Err(e) => {
                log::error!("folder watch could not start: {e}");
                return;
            }
        };
        for (_, root) in roots.iter() {
            // A folder on an unplugged drive cannot be watched; the scan
            // reports it missing, and the rest are still watched.
            if let Err(e) = debouncer.watch(root, RecursiveMode::Recursive) {
                log::warn!("cannot watch {}: {e}", root.display());
            }
        }
        match self.inner.lock() {
            Ok(mut slot) => *slot = Some(debouncer),
            Err(_) => log::error!("folder watch lock poisoned"),
        }
    }
}
