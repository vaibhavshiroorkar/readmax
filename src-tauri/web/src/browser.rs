//! What the worker calls. The database lives in the browser's private disk
//! space, through SQLite's "sahpool" storage. It locks its files, so only one
//! tab can have it open.

use crate::library::{CoverChange, Library as Answers};
use crate::reader::{PickedFile, Reader};
use js_sys::{Array, Uint8Array};
use readmax_core::error::Result;
use rsqlite_vfs::VfsFilesManager;
use sqlite_wasm_rs::WasmOsCallback;
use sqlite_wasm_vfs::sahpool::{OpfsSAHPoolCfgBuilder, install};
use std::path::Path;
use wasm_bindgen::prelude::*;

const DB: &str = "readmax.db";
const FOLDER: &str = "readmax-db";
/// Files the database may still add while it is open: its journal, a backup
/// before an upgrade with the backup's own journal, and one to spare.
const FREE_SLOTS: usize = 4;

#[wasm_bindgen]
extern "C" {
    #[wasm_bindgen(js_namespace = console, js_name = error)]
    fn log_error(message: &str);
    #[wasm_bindgen(js_namespace = console, js_name = warn)]
    fn log_warning(message: &str);
}

struct Console;

impl log::Log for Console {
    fn enabled(&self, m: &log::Metadata) -> bool {
        m.level() <= log::Level::Warn
    }

    fn log(&self, record: &log::Record) {
        match record.level() {
            log::Level::Error => log_error(&record.args().to_string()),
            log::Level::Warn => log_warning(&record.args().to_string()),
            _ => {}
        }
    }

    fn flush(&self) {}
}

#[wasm_bindgen(start)]
fn start() {
    std::panic::set_hook(Box::new(|info| log_error(&info.to_string())));
    // Fails only if a logger is already set, and nothing else sets one.
    if log::set_logger(&Console).is_ok() {
        log::set_max_level(log::LevelFilter::Warn);
    }
}

fn js<T>(result: Result<T>) -> std::result::Result<T, JsError> {
    result.map_err(|e| JsError::new(&e.to_string()))
}

#[wasm_bindgen]
pub struct Library(Answers);

#[wasm_bindgen]
impl Library {
    /// The library this browser keeps. Fails while another tab has it open.
    pub async fn open(now: f64) -> std::result::Result<Library, JsError> {
        let config = OpfsSAHPoolCfgBuilder::new()
            .directory(FOLDER)
            .initial_capacity(FREE_SLOTS + 1)
            .build();
        let pool = install::<WasmOsCallback>(&config, true)
            .await
            .map_err(|e| JsError::new(&e.to_string()))?;
        let used = pool.len().map_err(|e| JsError::new(&e.to_string()))?;
        pool.ensure_capacity(used + FREE_SLOTS)
            .await
            .map_err(|e| JsError::new(&e.to_string()))?;
        let exists = |path: &Path| {
            path.to_str()
                .is_some_and(|name| pool.contains(name).unwrap_or(false))
        };
        js(Answers::open(Path::new(DB), exists, now as i64)).map(Library)
    }

    /// A library that is gone when the tab closes, for a browser that keeps
    /// nothing (a private window).
    pub fn open_in_memory(now: f64) -> std::result::Result<Library, JsError> {
        js(Answers::open(Path::new(":memory:"), |_| false, now as i64)).map(Library)
    }

    /// Answers one of the apps' commands. `args` and the answer are JSON.
    pub fn call(
        &mut self,
        command: &str,
        args: &str,
        now: f64,
    ) -> std::result::Result<String, JsError> {
        js(self.0.call(command, args, now as i64))
    }

    /// What a picked file is, as JSON: `Look` of library.rs.
    pub fn look(&mut self, file: PickedFile) -> std::result::Result<String, JsError> {
        let name = file.name();
        js(self.0.look(&mut Reader::new(file), &name))
    }

    /// Adds a book whose file is already kept. The entry, as JSON.
    pub fn add(
        &mut self,
        file: PickedFile,
        hash: &str,
        now: f64,
    ) -> std::result::Result<String, JsError> {
        let (name, mtime) = (file.name(), file.mtime() as i64);
        let size = file.size() as i64;
        js(self.0.add(
            Box::new(Reader::new(file)),
            &name,
            (size, mtime),
            hash,
            now as i64,
        ))
    }

    /// Checks the kept file of a book that is being opened. None: it is gone.
    pub fn opened(
        &mut self,
        hash: &str,
        file: Option<PickedFile>,
        record: bool,
        now: f64,
    ) -> std::result::Result<(), JsError> {
        let mut file = file.map(Reader::new);
        js(self.0.opened(hash, file.as_mut(), record, now as i64))
    }

    /// Stores a cover from any common image, and returns its version.
    pub fn save_cover(
        &mut self,
        hash: &str,
        image: &[u8],
        custom: bool,
        now: f64,
    ) -> std::result::Result<f64, JsError> {
        js(self.0.save_cover(hash, image, custom, now as i64)).map(|version| version as f64)
    }

    /// Cover files to write or delete since the last time this was asked:
    /// `[folder, name, bytes or null]` each.
    pub fn cover_changes(&mut self) -> Array {
        self.0
            .cover_changes()
            .into_iter()
            .map(|CoverChange { folder, key, jpeg }| {
                Array::of3(
                    &folder.into(),
                    &format!("{key}.jpg").into(),
                    &jpeg.map_or(JsValue::NULL, |j| Uint8Array::from(j.as_slice()).into()),
                )
            })
            .collect()
    }
}
