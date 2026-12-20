//! The changes My files makes to the disk: plain file calls on desktop, the
//! folder's tree grant on Android. Each returns the id of what it made, as a
//! listing would give it.

use crate::error::{Error, Result};

pub trait Disk: Send + Sync {
    fn make_folder(&self, dir: &str, name: &str) -> Result<String>;
    fn rename(&self, id: &str, name: &str) -> Result<String>;
    /// Moves `id` from `from_dir` into `to_dir`, keeping its name.
    fn move_into(&self, id: &str, from_dir: &str, to_dir: &str) -> Result<String>;
    fn delete(&self, id: &str) -> Result<()>;
    /// Copies `from` (a path, or a content URI on Android) into `dir`.
    fn copy_in(&self, from: &str, dir: &str, name: &str) -> Result<String>;
}

#[cfg(desktop)]
pub use desktop::Desktop;

#[cfg(desktop)]
mod desktop {
    use super::*;
    use std::io;
    use std::path::Path;

    pub struct Desktop {
        /// Deletes go to the Recycle Bin. Tests delete for good instead, so
        /// they leave nothing in the user's bin.
        pub recycle: bool,
    }

    fn name_of(id: &str) -> Result<&std::ffi::OsStr> {
        Path::new(id)
            .file_name()
            .ok_or_else(|| Error::Internal(format!("{id} has no name")))
    }

    fn copy_all(from: &Path, to: &Path) -> io::Result<()> {
        if !from.is_dir() {
            return std::fs::copy(from, to).map(|_| ());
        }
        std::fs::create_dir(to)?;
        for entry in std::fs::read_dir(from)? {
            let entry = entry?;
            copy_all(&entry.path(), &to.join(entry.file_name()))?;
        }
        Ok(())
    }

    impl Disk for Desktop {
        fn make_folder(&self, dir: &str, name: &str) -> Result<String> {
            let path = Path::new(dir).join(name);
            std::fs::create_dir(&path)?;
            Ok(path.display().to_string())
        }

        fn rename(&self, id: &str, name: &str) -> Result<String> {
            let path = Path::new(id);
            let to = path.with_file_name(name);
            std::fs::rename(path, &to)?;
            Ok(to.display().to_string())
        }

        fn move_into(&self, id: &str, _from_dir: &str, to_dir: &str) -> Result<String> {
            let to = Path::new(to_dir).join(name_of(id)?);
            match std::fs::rename(id, &to) {
                Ok(()) => {}
                // Another drive: rename cannot cross it, so copy then delete.
                Err(e) if e.kind() == io::ErrorKind::CrossesDevices => {
                    log::info!("MYFILES moving {id} across drives: copy, then delete");
                    copy_all(Path::new(id), &to)?;
                    if Path::new(id).is_dir() {
                        std::fs::remove_dir_all(id)?;
                    } else {
                        std::fs::remove_file(id)?;
                    }
                }
                Err(e) => return Err(e.into()),
            }
            Ok(to.display().to_string())
        }

        fn delete(&self, id: &str) -> Result<()> {
            if self.recycle {
                return trash::delete(id).map_err(|e| {
                    Error::Internal(format!("could not move {id} to the Recycle Bin: {e}"))
                });
            }
            if Path::new(id).is_dir() {
                std::fs::remove_dir_all(id)?;
            } else {
                std::fs::remove_file(id)?;
            }
            Ok(())
        }

        fn copy_in(&self, from: &str, dir: &str, name: &str) -> Result<String> {
            let to = Path::new(dir).join(name);
            std::fs::copy(from, &to)?;
            Ok(to.display().to_string())
        }
    }
}

#[cfg(mobile)]
pub use android::Android;

#[cfg(mobile)]
mod android {
    use super::*;
    use tauri::AppHandle;
    use tauri_plugin_library::{
        CopyIntoArgs, CreateFolderArgs, InTreeArgs, LibraryExt, MoveDocumentArgs,
        RenameDocumentArgs,
    };

    /// `trees`: the library folders' tree URIs, as stored when picked.
    pub struct Android {
        pub app: AppHandle,
        pub trees: Vec<String>,
    }

    impl Android {
        /// The stored tree URI of the folder `id` is in. Kotlin checks the
        /// write grant on that exact URI, as the picker gave it.
        fn tree_of(&self, id: &str) -> Result<String> {
            self.trees
                .iter()
                .find(|tree| crate::library::my_files::paths::contains(tree, id))
                .cloned()
                .ok_or_else(|| Error::Internal(format!("{id} is in no library folder")))
        }
    }

    fn fail(what: &str) -> impl Fn(tauri_plugin_library::Error) -> Error + '_ {
        move |e| Error::Internal(format!("{what}: {e}"))
    }

    impl Disk for Android {
        fn make_folder(&self, dir: &str, name: &str) -> Result<String> {
            let made = self
                .app
                .library()
                .create_folder(CreateFolderArgs {
                    tree: self.tree_of(dir)?,
                    dir: dir.into(),
                    name: name.into(),
                })
                .map_err(fail("making the folder"))?;
            Ok(made.uri)
        }

        fn rename(&self, id: &str, name: &str) -> Result<String> {
            let done = self
                .app
                .library()
                .rename_document(RenameDocumentArgs {
                    tree: self.tree_of(id)?,
                    uri: id.into(),
                    name: name.into(),
                })
                .map_err(fail("renaming"))?;
            Ok(done.uri)
        }

        fn move_into(&self, id: &str, from_dir: &str, to_dir: &str) -> Result<String> {
            let done = self
                .app
                .library()
                .move_document(MoveDocumentArgs {
                    tree: self.tree_of(id)?,
                    uri: id.into(),
                    from: from_dir.into(),
                    to_tree: self.tree_of(to_dir)?,
                    to: to_dir.into(),
                })
                .map_err(fail("moving"))?;
            Ok(done.uri)
        }

        fn delete(&self, id: &str) -> Result<()> {
            self.app
                .library()
                .delete_in_tree(InTreeArgs {
                    tree: self.tree_of(id)?,
                    uri: id.into(),
                })
                .map_err(fail("deleting"))
        }

        fn copy_in(&self, from: &str, dir: &str, name: &str) -> Result<String> {
            let done = self
                .app
                .library()
                .copy_into(CopyIntoArgs {
                    from: from.into(),
                    tree: self.tree_of(dir)?,
                    dir: dir.into(),
                    name: name.into(),
                })
                .map_err(fail("copying"))?;
            Ok(done.uri)
        }
    }
}
