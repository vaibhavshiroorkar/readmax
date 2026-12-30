//! Reads a file of the browser as Rust reads a file on a disk.

use js_sys::Uint8Array;
use std::io::{self, Read, Seek, SeekFrom};
use wasm_bindgen::prelude::*;

/// Asked for at once: one trip to the browser costs far more than the bytes.
const CHUNK: u64 = 256 * 1024;

#[wasm_bindgen]
extern "C" {
    /// `PickedFile` of src/web/core.ts.
    pub type PickedFile;

    #[wasm_bindgen(method, getter)]
    pub fn name(this: &PickedFile) -> String;
    #[wasm_bindgen(method, getter)]
    pub fn size(this: &PickedFile) -> f64;
    #[wasm_bindgen(method, getter)]
    pub fn mtime(this: &PickedFile) -> f64;
    #[wasm_bindgen(method, catch)]
    fn read(this: &PickedFile, start: f64, end: f64) -> Result<Uint8Array, JsValue>;
}

pub struct Reader {
    file: PickedFile,
    size: u64,
    at: u64,
    chunk: Vec<u8>,
    chunk_start: u64,
}

impl Reader {
    pub fn new(file: PickedFile) -> Self {
        Self {
            size: file.size() as u64,
            file,
            at: 0,
            chunk: Vec::new(),
            chunk_start: 0,
        }
    }

    /// The bytes from here on that are already in memory.
    fn ready(&self) -> &[u8] {
        self.at
            .checked_sub(self.chunk_start)
            .and_then(|skip| self.chunk.get(skip as usize..))
            .unwrap_or_default()
    }

    fn load(&mut self) -> io::Result<()> {
        let end = (self.at + CHUNK).min(self.size);
        let bytes = self
            .file
            .read(self.at as f64, end as f64)
            .map_err(|e| io::Error::other(format!("{e:?}")))?;
        self.chunk = bytes.to_vec();
        self.chunk_start = self.at;
        Ok(())
    }
}

impl Read for Reader {
    fn read(&mut self, out: &mut [u8]) -> io::Result<usize> {
        if self.at >= self.size || out.is_empty() {
            return Ok(0);
        }
        if self.ready().is_empty() {
            self.load()?;
        }
        let ready = self.ready();
        let n = ready.len().min(out.len());
        out[..n].copy_from_slice(&ready[..n]);
        self.at += n as u64;
        Ok(n)
    }
}

impl Seek for Reader {
    fn seek(&mut self, to: SeekFrom) -> io::Result<u64> {
        let at = match to {
            SeekFrom::Start(n) => Some(n),
            SeekFrom::End(n) => self.size.checked_add_signed(n),
            SeekFrom::Current(n) => self.at.checked_add_signed(n),
        };
        self.at = at.ok_or_else(|| {
            io::Error::new(
                io::ErrorKind::InvalidInput,
                "seek before the start of a file",
            )
        })?;
        Ok(self.at)
    }
}
