//! What each My files action does, apart from the command plumbing: check
//! the ids, change the disk, then bring the library's records in step.

use super::disk::Disk;
use super::{names, paths};
use crate::book_sync::protocol::free_name;
use crate::books::BOOK_FORMATS;
use crate::books::hash::partial_md5;
use crate::error::{Error, Result};
use crate::library::models::Folder;
use crate::library::problems::Already;
use crate::library::same::library_copy;
use crate::library::source;
use crate::store::Store;
use serde::Serialize;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};

/// One row of a folder: a file or a folder on the disk, with its book when
/// the library has one at that path.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Item {
    pub id: String,
    pub name: String,
    pub is_dir: bool,
    pub size: i64,
    /// Unix ms; 0 when the provider does not say.
    pub mtime: i64,
    pub hash: Option<String>,
}

/// What a change to several rows did.
#[derive(Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Outcome {
    pub done: usize,
    /// One line per row left alone, said for the user.
    pub skipped: Vec<String>,
    /// Books deleted from the library because their last copy went.
    pub gone: Vec<String>,
}

fn lock(store: &Mutex<Store>) -> Result<MutexGuard<'_, Store>> {
    store
        .lock()
        .map_err(|_| Error::Internal("the library database lock is poisoned".into()))
}

fn say(text: impl Into<String>) -> Error {
    Error::Internal(text.into())
}

fn outside() -> Error {
    say("That is not in your library folders.")
}

fn name_of(id: &str) -> String {
    source::logical(id)
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_default()
}

/// Checks `id` is in the folder and is not the folder itself.
fn check_item(folder: &Folder, id: &str) -> Result<()> {
    if id == folder.path || !paths::contains(&folder.path, id) {
        return Err(outside());
    }
    Ok(())
}

/// A name already used in `dir` by anything other than `except`.
fn taken(dir: &str, name: &str, except: Option<&str>) -> Result<bool> {
    Ok(source::list(dir)?
        .entries
        .iter()
        .any(|e| Some(e.id.as_str()) != except && names::same(&e.name, name)))
}

/// The library's files under `item` (or `item` itself), each with its
/// place relative to `item`: empty for the item itself.
fn rows_under(store: &Mutex<Store>, folder_id: i64, item: &str) -> Result<Vec<(String, PathBuf)>> {
    Ok(lock(store)?
        .folder_files(folder_id)?
        .into_keys()
        .filter_map(|path| paths::rel(item, &path).map(|rel| (path, rel)))
        .collect())
}

/// Points the rows that were under the old item at the same files under
/// `new_id`. A folder's children get new ids too, so they are listed again.
fn repath(
    store: &Mutex<Store>,
    rows: Vec<(String, PathBuf)>,
    new_id: &str,
    from: i64,
    to: i64,
) -> Result<()> {
    let moves: Vec<(String, String)> = match rows.as_slice() {
        [] => return Ok(()),
        [(old, rel)] if rel.as_os_str().is_empty() => vec![(old.clone(), new_id.to_string())],
        _ => {
            let found = paths::files_under(new_id)?;
            rows.into_iter()
                .filter_map(|(old, rel)| found.get(&rel).map(|new| (old, new.clone())))
                .collect()
        }
    };
    Ok(lock(store)?.repath_files(&moves, from, to)?)
}

pub fn list(store: &Mutex<Store>, folder: &Folder, dir: &str) -> Result<Vec<Item>> {
    if !paths::contains(&folder.path, dir) {
        return Err(outside());
    }
    let listing = source::list(dir)?;
    for e in &listing.errors {
        log::warn!("MYFILES could not read {e}");
    }
    let known = lock(store)?.folder_files(folder.id)?;
    Ok(listing
        .entries
        .into_iter()
        .map(|e| Item {
            hash: known
                .get(&e.id)
                .filter(|k| !k.missing)
                .map(|k| k.hash.clone()),
            id: e.id,
            name: e.name,
            is_dir: e.is_dir,
            size: e.size,
            mtime: e.mtime,
        })
        .collect())
}

pub fn new_folder(disk: &dyn Disk, folder: &Folder, dir: &str, name: &str) -> Result<String> {
    if !paths::contains(&folder.path, dir) {
        return Err(outside());
    }
    let name = names::check(name).map_err(say)?;
    if taken(dir, &name, None)? {
        return Err(say(format!("{name} is already here.")));
    }
    disk.make_folder(dir, &name)
}

pub fn rename(
    store: &Mutex<Store>,
    disk: &dyn Disk,
    folder: &Folder,
    dir: &str,
    id: &str,
    name: &str,
) -> Result<String> {
    check_item(folder, id)?;
    if !paths::is_child(dir, id) {
        return Err(outside());
    }
    let name = names::check(name).map_err(say)?;
    if name == name_of(id) {
        return Ok(id.to_string());
    }
    if taken(dir, &name, Some(id))? {
        return Err(say(format!("{name} is already here.")));
    }
    let rows = rows_under(store, folder.id, id)?;
    let new_id = disk.rename(id, &name)?;
    repath(store, rows, &new_id, folder.id, folder.id)?;
    Ok(new_id)
}

pub struct Place<'a> {
    pub folder: &'a Folder,
    pub dir: &'a str,
}

pub fn move_items(
    store: &Mutex<Store>,
    disk: &dyn Disk,
    from: Place,
    ids: &[String],
    to: Place,
) -> Result<Outcome> {
    if !paths::contains(&from.folder.path, from.dir) || !paths::contains(&to.folder.path, to.dir) {
        return Err(outside());
    }
    let mut out = Outcome::default();
    for id in ids {
        check_item(from.folder, id)?;
        if !paths::is_child(from.dir, id) {
            return Err(outside());
        }
        let name = name_of(id);
        if paths::rel(id, to.dir).is_some() {
            out.skipped.push(format!("{name} cannot go inside itself."));
            continue;
        }
        if from.dir == to.dir {
            continue;
        }
        if taken(to.dir, &name, None)? {
            out.skipped
                .push(format!("{name} is already in that folder."));
            continue;
        }
        let rows = rows_under(store, from.folder.id, id)?;
        match disk.move_into(id, from.dir, to.dir) {
            Ok(new_id) => {
                repath(store, rows, &new_id, from.folder.id, to.folder.id)?;
                out.done += 1;
            }
            Err(e) => {
                log::error!("MYFILES_MOVE_FAILED {id}: {e}");
                out.skipped.push(format!("{name}: {e}"));
            }
        }
    }
    Ok(out)
}

/// Deletes rows of a library folder, or with `folder` None, books added
/// from outside any folder.
pub fn delete_items(
    store: &Mutex<Store>,
    disk: &dyn Disk,
    folder: Option<&Folder>,
    ids: &[String],
    now: i64,
) -> Result<Outcome> {
    let mut out = Outcome::default();
    for id in ids {
        let rows: Vec<String> = match folder {
            Some(folder) => {
                check_item(folder, id)?;
                rows_under(store, folder.id, id)?
                    .into_iter()
                    .map(|(path, _)| path)
                    .collect()
            }
            None => {
                let loose = lock(store)?
                    .library_files()?
                    .into_iter()
                    .any(|f| f.file.path == *id && f.file.folder_id.is_none());
                if !loose {
                    return Err(outside());
                }
                vec![id.clone()]
            }
        };
        if let Err(e) = disk.delete(id) {
            log::error!("MYFILES_DELETE_FAILED {id}: {e}");
            out.skipped.push(format!("{}: {e}", name_of(id)));
            continue;
        }
        out.gone.extend(lock(store)?.forget_files(&rows, now)?);
        out.done += 1;
    }
    Ok(out)
}

/// What adding files did: names copied in, and books left out.
#[derive(Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Added {
    pub added: Vec<String>,
    /// Already in the library, byte for byte.
    pub already: Vec<Already>,
    /// Not a book Readmax opens, or could not be copied.
    pub skipped: Vec<String>,
}

pub fn add_files(
    store: &Mutex<Store>,
    disk: &dyn Disk,
    folder: &Folder,
    dir: &str,
    sources: &[String],
) -> Result<Added> {
    if !paths::contains(&folder.path, dir) {
        return Err(outside());
    }
    let mut out = Added::default();
    for from in sources {
        let name = source::stat(from)?.name;
        if !BOOK_FORMATS.contains(&source::format_of(&name).as_str()) {
            out.skipped
                .push(format!("{name} is not a book Readmax opens."));
            continue;
        }
        let hash = partial_md5(Path::new(from))?;
        if let Some(path) = library_copy(store, &hash, from)? {
            out.already.push(Already { name, path, hash });
            continue;
        }
        let names: Vec<String> = source::list(dir)?
            .entries
            .into_iter()
            .map(|e| e.name)
            .collect();
        let free = free_name(&name, |n| names.iter().any(|t| names::same(t, n)));
        // The user put this file here on purpose, even if it was deleted once.
        lock(store)?.allow_book_import(&hash)?;
        match disk.copy_in(from, dir, &free) {
            Ok(_) => out.added.push(free),
            Err(e) => {
                log::error!("MYFILES_ADD_FAILED {from}: {e}");
                out.skipped.push(format!("{name}: {e}"));
            }
        }
    }
    Ok(out)
}

/// Books added from outside any folder, before there was a main folder.
pub fn elsewhere(store: &Mutex<Store>) -> Result<Vec<Item>> {
    let files = lock(store)?.library_files()?;
    Ok(files
        .into_iter()
        .filter(|f| f.file.folder_id.is_none() && !f.file.missing)
        .map(|f| {
            let stat = source::stat(&f.file.path).ok();
            Item {
                name: f.file.name.clone().unwrap_or_else(|| name_of(&f.file.path)),
                size: stat.as_ref().map_or(0, |s| s.size),
                mtime: stat.as_ref().map_or(0, |s| s.mtime),
                id: f.file.path,
                is_dir: false,
                hash: Some(f.hash),
            }
        })
        .collect())
}

#[cfg(all(test, desktop))]
mod tests {
    use super::super::disk::Desktop;
    use super::*;
    use std::fs;

    const DISK: Desktop = Desktop { recycle: false };

    struct Lib {
        _tmp: tempfile::TempDir,
        root: PathBuf,
        store: Mutex<Store>,
        folder: Folder,
    }

    fn lib() -> Lib {
        let tmp = tempfile::tempdir().unwrap();
        let root = tmp.path().join("Readmax");
        fs::create_dir_all(root.join("Fantasy")).unwrap();
        let s = Store::in_memory().unwrap();
        let folder = s.add_folder(&root.display().to_string(), 1).unwrap();
        Lib {
            _tmp: tmp,
            root,
            store: Mutex::new(s),
            folder,
        }
    }

    impl Lib {
        fn id(&self, rel: &str) -> String {
            let mut p = self.root.clone();
            for part in rel.split('/').filter(|p| !p.is_empty()) {
                p.push(part);
            }
            p.display().to_string()
        }

        /// A book file on disk and in the library.
        fn book(&self, rel: &str, hash: &str) -> String {
            let id = self.id(rel);
            fs::write(&id, hash).unwrap();
            let s = self.store.lock().unwrap();
            s.ensure_book(hash, "epub", 1).unwrap();
            s.upsert_file(&id, hash, Some(self.folder.id), 1, 1, 1)
                .unwrap();
            id
        }

        fn paths_of(&self, hash: &str) -> Vec<String> {
            let s = self.store.lock().unwrap();
            s.files_of(hash)
                .unwrap()
                .into_iter()
                .filter(|f| !f.missing)
                .map(|f| f.path)
                .collect()
        }

        fn dir(&self) -> String {
            self.folder.path.clone()
        }
    }

    #[test]
    fn a_listing_joins_the_disk_with_the_library() {
        let l = lib();
        l.book("Dune.epub", "h");
        fs::write(l.id("notes.txt"), b"x").unwrap();
        let mut items = list(&l.store, &l.folder, &l.dir()).unwrap();
        items.sort_by(|a, b| a.name.cmp(&b.name));
        let names: Vec<_> = items.iter().map(|i| i.name.as_str()).collect();
        assert_eq!(names, ["Dune.epub", "Fantasy", "notes.txt"]);
        assert_eq!(items[0].hash.as_deref(), Some("h"));
        assert!(items[1].is_dir);
        assert_eq!(items[2].hash, None);
    }

    #[test]
    fn nothing_outside_the_folder_is_listed_or_changed() {
        let l = lib();
        let outside_dir = l.root.parent().unwrap().display().to_string();
        assert!(list(&l.store, &l.folder, &outside_dir).is_err());
        assert!(new_folder(&DISK, &l.folder, &outside_dir, "x").is_err());
        let up = format!("{}{}..", l.dir(), std::path::MAIN_SEPARATOR);
        assert!(list(&l.store, &l.folder, &up).is_err());
        // The library folder itself cannot be renamed or deleted from here.
        let parent = outside_dir.clone();
        assert!(rename(&l.store, &DISK, &l.folder, &parent, &l.dir(), "x").is_err());
        assert!(delete_items(&l.store, &DISK, Some(&l.folder), &[l.dir()], 1).is_err());
        assert!(l.root.is_dir());
    }

    #[test]
    fn a_new_folder_appears_and_a_taken_name_is_refused() {
        let l = lib();
        let made = new_folder(&DISK, &l.folder, &l.dir(), " Sci-Fi ").unwrap();
        assert_eq!(made, l.id("Sci-Fi"));
        assert!(Path::new(&made).is_dir());
        let again = new_folder(&DISK, &l.folder, &l.dir(), "sci-fi").unwrap_err();
        assert_eq!(again.to_string(), "sci-fi is already here.");
        assert!(new_folder(&DISK, &l.folder, &l.dir(), "a/b").is_err());
    }

    #[test]
    fn renaming_a_book_keeps_it_in_the_library() {
        let l = lib();
        let id = l.book("Dune.epub", "h");
        let new = rename(&l.store, &DISK, &l.folder, &l.dir(), &id, "Dune 1965.epub").unwrap();
        assert_eq!(new, l.id("Dune 1965.epub"));
        assert!(Path::new(&new).is_file());
        assert_eq!(l.paths_of("h"), [new]);
    }

    #[test]
    fn renaming_a_folder_moves_the_books_inside() {
        let l = lib();
        l.book("Fantasy/Dune.epub", "h");
        let dir = l.id("Fantasy");
        rename(&l.store, &DISK, &l.folder, &l.dir(), &dir, "Sci-Fi").unwrap();
        assert_eq!(l.paths_of("h"), [l.id("Sci-Fi/Dune.epub")]);
    }

    #[test]
    fn a_rename_onto_a_taken_name_is_refused() {
        let l = lib();
        let id = l.book("Dune.epub", "h");
        l.book("Emma.epub", "e");
        let err = rename(&l.store, &DISK, &l.folder, &l.dir(), &id, "EMMA.epub").unwrap_err();
        assert_eq!(err.to_string(), "EMMA.epub is already here.");
        assert!(Path::new(&id).is_file());
    }

    #[test]
    fn moving_books_into_a_folder_and_a_folder_into_itself() {
        let l = lib();
        let dune = l.book("Dune.epub", "h");
        let fantasy = l.id("Fantasy");
        let here = Place {
            folder: &l.folder,
            dir: &l.dir(),
        };
        let into = Place {
            folder: &l.folder,
            dir: &fantasy,
        };
        let out = move_items(&l.store, &DISK, here, &[dune], into).unwrap();
        assert_eq!(out.done, 1);
        assert_eq!(l.paths_of("h"), [l.id("Fantasy/Dune.epub")]);

        let root = l.dir();
        let here = Place {
            folder: &l.folder,
            dir: &root,
        };
        let into = Place {
            folder: &l.folder,
            dir: &fantasy,
        };
        let out = move_items(&l.store, &DISK, here, std::slice::from_ref(&fantasy), into).unwrap();
        assert_eq!(out.done, 0);
        assert_eq!(out.skipped, ["Fantasy cannot go inside itself."]);
    }

    #[test]
    fn a_move_between_library_folders_changes_the_folder() {
        let l = lib();
        let other_root = l.root.parent().unwrap().join("Comics");
        fs::create_dir_all(&other_root).unwrap();
        let other = l
            .store
            .lock()
            .unwrap()
            .add_folder(&other_root.display().to_string(), 1)
            .unwrap();
        let dune = l.book("Dune.epub", "h");
        let out = move_items(
            &l.store,
            &DISK,
            Place {
                folder: &l.folder,
                dir: &l.dir(),
            },
            &[dune],
            Place {
                folder: &other,
                dir: &other.path,
            },
        )
        .unwrap();
        assert_eq!(out.done, 1);
        let files = l.store.lock().unwrap().files_of("h").unwrap();
        assert_eq!(files[0].folder_id, Some(other.id));
        assert!(other_root.join("Dune.epub").is_file());
    }

    #[test]
    fn deleting_the_last_copy_deletes_the_book() {
        let l = lib();
        let dune = l.book("Fantasy/Dune.epub", "h");
        let emma = l.book("Emma.epub", "e");
        l.book("Emma copy.epub", "e");
        let out = delete_items(
            &l.store,
            &DISK,
            Some(&l.folder),
            &[l.id("Fantasy"), emma.clone()],
            9,
        )
        .unwrap();
        assert_eq!(out.done, 2);
        assert_eq!(out.gone, ["h"]);
        assert!(!Path::new(&dune).exists());
        assert!(!Path::new(&emma).exists());
        let s = l.store.lock().unwrap();
        assert!(s.book_was_deleted("h").unwrap());
        assert_eq!(s.book("e").unwrap().unwrap().copies, 1);
    }

    #[test]
    fn adding_copies_books_and_leaves_out_the_rest() {
        let l = lib();
        l.book("Dune.epub", "h");
        let elsewhere = l.root.parent().unwrap();
        let new = elsewhere.join("Emma.epub");
        fs::write(&new, b"emma").unwrap();
        let notes = elsewhere.join("notes.txt");
        fs::write(&notes, b"n").unwrap();
        // Same content as the library's Dune: a book already there.
        let dup = elsewhere.join("Dune again.epub");
        fs::write(&dup, b"x").unwrap();
        let dup_hash = partial_md5(&dup).unwrap();
        l.book("Old Dune.epub", &dup_hash);
        fs::write(l.id("Old Dune.epub"), b"x").unwrap();
        // A file of the same name is already in the folder.
        fs::write(l.id("Fantasy/Emma.epub"), b"other").unwrap();

        let fantasy = l.id("Fantasy");
        let sources: Vec<String> = [&new, &notes, &dup]
            .iter()
            .map(|p| p.display().to_string())
            .collect();
        let out = add_files(&l.store, &DISK, &l.folder, &fantasy, &sources).unwrap();
        assert_eq!(out.added, ["Emma (2).epub"]);
        assert_eq!(out.skipped, ["notes.txt is not a book Readmax opens."]);
        assert_eq!(
            out.already,
            [Already {
                name: "Dune again.epub".into(),
                path: l.id("Old Dune.epub"),
                hash: dup_hash,
            }]
        );
        assert_eq!(fs::read(l.id("Fantasy/Emma (2).epub")).unwrap(), b"emma");
        assert!(new.is_file(), "the original stays");
    }
}
