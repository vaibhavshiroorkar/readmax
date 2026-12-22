//! Whether two files are the same book, byte for byte.
//!
//! A book's id is a partial MD5: twelve samples (books/hash.rs). Two files
//! that differ between the samples, such as a PDF with notes appended, share
//! an id. So before Readmax leaves a file out or deletes one because "you
//! have it already", it compares the whole files here.

use super::models::FileEntry;
use super::source;
use crate::error::{Error, Result};
use crate::store::Store;
use std::io::{self, Read};
use std::sync::Mutex;

const CHUNK: u64 = 256 * 1024;

/// True when both ids name one file on the disk, however they are spelled.
pub fn same_file(a: &str, b: &str) -> bool {
    if a == b {
        return true;
    }
    match (source::is_content(a), source::is_content(b)) {
        (true, true) => source::logical(a) == source::logical(b),
        (false, false) => match (std::fs::canonicalize(a), std::fs::canonicalize(b)) {
            (Ok(a), Ok(b)) => a == b,
            _ => false,
        },
        _ => false,
    }
}

/// True when both files hold the same bytes.
pub fn same_contents(a: &str, b: &str) -> io::Result<bool> {
    let (mut a, mut b) = (source::open(a)?, source::open(b)?);
    if a.metadata()?.len() != b.metadata()?.len() {
        return Ok(false);
    }
    let (mut left, mut right) = (Vec::new(), Vec::new());
    loop {
        left.clear();
        right.clear();
        a.by_ref().take(CHUNK).read_to_end(&mut left)?;
        b.by_ref().take(CHUNK).read_to_end(&mut right)?;
        if left != right {
            return Ok(false);
        }
        if left.is_empty() {
            return Ok(true);
        }
    }
}

/// Files of `hash` that are present in a library folder. A copy outside the
/// folders is the user's own original, not a second copy.
fn in_folders(store: &Mutex<Store>, hash: &str) -> Result<Vec<FileEntry>> {
    let mut files = lock(store)?.files_of(hash)?;
    files.retain(|f| !f.missing && f.folder_id.is_some());
    Ok(files)
}

/// Another file in a library folder with the same bytes as `file`, never
/// `file` itself. A recorded file that is gone is flagged missing.
pub fn other_copy(store: &Mutex<Store>, hash: &str, file: &str) -> Result<Option<String>> {
    // Fails here when `file` cannot be read, so an error below is about the
    // library's own copy.
    drop(source::open(file)?);
    for known in in_folders(store, hash)? {
        if same_file(&known.path, file) {
            continue;
        }
        match same_contents(&known.path, file) {
            Ok(true) => return Ok(Some(known.path)),
            Ok(false) => log::info!("SAME_ID_DIFFERENT_FILE {} and {file}", known.path),
            Err(e) if e.kind() == io::ErrorKind::NotFound => {
                lock(store)?.set_file_missing(&known.path, true)?;
            }
            // Not proven the same, so the new file is kept.
            Err(e) => log::warn!("COMPARE_FAILED {}: {e}", known.path),
        }
    }
    Ok(None)
}

/// The library's own copy of `file`: the file itself when it already sits
/// in a library folder, or another with the same bytes.
pub fn library_copy(store: &Mutex<Store>, hash: &str, file: &str) -> Result<Option<String>> {
    let itself = in_folders(store, hash)?
        .into_iter()
        .find(|known| same_file(&known.path, file));
    match itself {
        Some(known) => Ok(Some(known.path)),
        None => other_copy(store, hash, file),
    }
}

pub(crate) fn lock(store: &Mutex<Store>) -> Result<std::sync::MutexGuard<'_, Store>> {
    store
        .lock()
        .map_err(|_| Error::Internal("the library database lock is poisoned".into()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::books::hash::partial_md5;
    use std::path::Path;

    /// Two files with one partial MD5 that differ past the first samples.
    fn twins(dir: &Path) -> (String, String) {
        let mut data = vec![7u8; 10_000];
        let a = dir.join("a.pdf");
        std::fs::write(&a, &data).unwrap();
        data[3000] = 1;
        let b = dir.join("b.pdf");
        std::fs::write(&b, &data).unwrap();
        assert_eq!(partial_md5(&a).unwrap(), partial_md5(&b).unwrap());
        (a.display().to_string(), b.display().to_string())
    }

    fn store_with(path: &str, hash: &str, in_folder: bool) -> Mutex<Store> {
        let s = Store::in_memory().unwrap();
        let folder = s.add_folder("C:/Books", 1).unwrap();
        s.ensure_book(hash, "pdf", 1).unwrap();
        s.upsert_file(path, hash, in_folder.then_some(folder.id), 1, 1, 1)
            .unwrap();
        Mutex::new(s)
    }

    #[test]
    fn one_id_with_different_bytes_is_not_the_same_file() {
        let dir = tempfile::tempdir().unwrap();
        let (a, b) = twins(dir.path());
        assert!(!same_contents(&a, &b).unwrap());
        let hash = partial_md5(Path::new(&a)).unwrap();
        let store = store_with(&a, &hash, true);
        assert_eq!(library_copy(&store, &hash, &b).unwrap(), None);
    }

    #[test]
    fn a_longer_file_is_not_the_same() {
        let dir = tempfile::tempdir().unwrap();
        let a = dir.path().join("a.pdf").display().to_string();
        let b = dir.path().join("b.pdf").display().to_string();
        std::fs::write(&a, vec![7u8; 300_000]).unwrap();
        std::fs::write(&b, vec![7u8; 300_001]).unwrap();
        assert!(!same_contents(&a, &b).unwrap());
        std::fs::write(&b, vec![7u8; 300_000]).unwrap();
        assert!(same_contents(&a, &b).unwrap());
    }

    #[test]
    fn equal_bytes_in_a_library_folder_are_found() {
        let dir = tempfile::tempdir().unwrap();
        let (a, _) = twins(dir.path());
        let copy = dir.path().join("copy.pdf").display().to_string();
        std::fs::copy(&a, &copy).unwrap();
        let store = store_with(&a, "h", true);
        assert_eq!(
            library_copy(&store, "h", &copy).unwrap().as_deref(),
            Some(a.as_str())
        );
        // An original outside the folders is not a library copy.
        let store = store_with(&a, "h", false);
        assert_eq!(library_copy(&store, "h", &copy).unwrap(), None);
    }

    #[test]
    fn a_file_is_never_its_own_duplicate() {
        let dir = tempfile::tempdir().unwrap();
        let (a, _) = twins(dir.path());
        let store = store_with(&a, "h", true);
        // The same file, spelled another way.
        let odd = dir.path().join(".").join("a.pdf").display().to_string();
        assert_eq!(other_copy(&store, "h", &odd).unwrap(), None);
        assert_eq!(
            library_copy(&store, "h", &odd).unwrap().as_deref(),
            Some(a.as_str())
        );
    }

    #[test]
    fn a_library_copy_that_is_gone_is_flagged_missing() {
        let dir = tempfile::tempdir().unwrap();
        let (a, b) = twins(dir.path());
        let store = store_with(&a, "h", true);
        std::fs::remove_file(&a).unwrap();
        assert_eq!(library_copy(&store, "h", &b).unwrap(), None);
        assert!(store.lock().unwrap().files_of("h").unwrap()[0].missing);
    }
}
