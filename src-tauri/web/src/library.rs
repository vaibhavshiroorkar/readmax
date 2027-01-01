//! The library commands of the apps, answered without Tauri. Arguments and
//! answers have the same names as there, so the page cannot tell the two
//! apart. Files are the worker's business: it says what it read and keeps
//! what this asks it to keep.

use readmax_core::books::formats::file_info_of;
use readmax_core::books::hash::partial_md5_of;
use readmax_core::books::{free_name, models::BookEntry};
use readmax_core::error::{Error, Result};
use readmax_core::library::covers::CoverFiles;
use readmax_core::library::meta::ReadSeek;
use readmax_core::library::{actions, covers, problem_list, scan};
use readmax_core::store::Store;
use serde::Serialize;
use serde::de::DeserializeOwned;
use serde_json::Value;
use std::cell::RefCell;
use std::path::Path;
use std::sync::Mutex;

/// The browser's own space, as the one library folder. A book's path is this
/// and its name; the file on disk is named after the book's id.
const FOLDER: &str = "browser:/";

/// A cover file the worker must write, or delete when there is no `jpeg`.
#[derive(Debug, PartialEq)]
pub struct CoverChange {
    /// `covers` or `custom`.
    pub folder: &'static str,
    pub key: String,
    pub jpeg: Option<Vec<u8>>,
}

/// Collects cover changes: a browser writes files only in its own time.
struct Changes {
    folder: &'static str,
    waiting: RefCell<Vec<CoverChange>>,
}

impl Changes {
    fn of(folder: &'static str) -> Self {
        Self {
            folder,
            waiting: RefCell::default(),
        }
    }

    fn push(&self, key: &str, jpeg: Option<Vec<u8>>) {
        self.waiting.borrow_mut().push(CoverChange {
            folder: self.folder,
            key: key.to_owned(),
            jpeg,
        });
    }
}

impl CoverFiles for Changes {
    fn save(&self, key: &str, jpeg: &[u8]) -> std::io::Result<()> {
        self.push(key, Some(jpeg.to_vec()));
        Ok(())
    }

    fn remove(&self, key: &str) {
        self.push(key, None);
    }
}

/// What a picked file is.
#[derive(Debug, PartialEq, Serialize)]
pub struct Look {
    pub hash: String,
    /// Where the library has a present book with this id.
    pub known: Option<String>,
}

pub struct Library {
    store: Mutex<Store>,
    folder: i64,
    cached: Changes,
    custom: Changes,
}

fn json<T: Serialize>(value: &T) -> Result<String> {
    serde_json::to_string(value).map_err(|e| Error::Internal(e.to_string()))
}

/// One argument of a command. An absent one counts as null, as in Tauri.
fn arg<T: DeserializeOwned>(args: &Value, name: &str) -> Result<T> {
    serde_json::from_value(args.get(name).cloned().unwrap_or(Value::Null))
        .map_err(|e| Error::Internal(format!("bad argument \"{name}\": {e}")))
}

impl Library {
    /// `exists` says whether a database backup is already kept.
    pub fn open(path: &Path, exists: impl Fn(&Path) -> bool, now: i64) -> Result<Self> {
        let store = Store::open_with(path, exists)?;
        let folders = store.folders()?;
        let folder = match folders.iter().find(|f| f.path == FOLDER) {
            Some(folder) => folder.id,
            None => store.add_folder(FOLDER, now)?.id,
        };
        Ok(Self {
            store: Mutex::new(store),
            folder,
            cached: Changes::of("covers"),
            custom: Changes::of("custom"),
        })
    }

    pub fn call(&mut self, command: &str, args: &str, now: i64) -> Result<String> {
        let args: Value = serde_json::from_str(args)
            .map_err(|e| Error::Internal(format!("bad arguments for {command}: {e}")))?;
        let s = self
            .store
            .get_mut()
            .map_err(|_| Error::Internal("book store lock poisoned".into()))?;
        let covers = actions::Covers {
            cached: &self.cached,
            custom: &self.custom,
        };
        let hash = || arg::<String>(&args, "hash");
        match command {
            "library_books" => json(&s.all_books()?),
            "library_files" => json(&s.library_files()?),
            "library_folders" => json(&s.folders()?),
            "library_problems" => json(&problem_list::list(s)?),
            "recent_books" => json(&s.recent_books(arg(&args, "limit")?)?),
            "book_files" => json(&s.files_of(&hash()?)?),
            "get_position" => json(&s.position(&hash()?)?),
            "save_position" => json(&s.save_position(&hash()?, &arg(&args, "locator")?, now)?),
            "book_marks" => json(&s.book_marks(&hash()?)?),
            "save_marks" => json(&s.save_marks(&arg::<Vec<_>>(&args, "marks")?)?),
            "set_book_meta" => {
                let title: Option<String> = arg(&args, "title")?;
                let author: Option<String> = arg(&args, "author")?;
                json(&s.set_book_meta(&hash()?, title.as_deref(), author.as_deref())?)
            }
            "set_book_title" => {
                let title: Option<String> = arg(&args, "title")?;
                json(&s.set_custom_title(&hash()?, title.as_deref())?)
            }
            "set_read_mark" => {
                let hashes: Vec<String> = arg(&args, "hashes")?;
                json(&s.set_read_mark(&hashes, arg(&args, "mark")?)?)
            }
            "set_favourite" => {
                let hashes: Vec<String> = arg(&args, "hashes")?;
                json(&s.set_favourite(&hashes, arg(&args, "favourite")?)?)
            }
            "set_series" => {
                let series: Option<String> = arg(&args, "series")?;
                let series = series.as_deref().map(str::trim).filter(|s| !s.is_empty());
                json(&s.set_series(&hash()?, series, arg(&args, "index")?)?)
            }
            "set_tags" => json(&s.set_tags(&hash()?, &arg::<Vec<String>>(&args, "tags")?)?),
            "list_shelves" => json(&s.shelves()?),
            "create_shelf" => json(&s.create_shelf(&arg::<String>(&args, "name")?, now)?),
            "rename_group" => {
                let (from, to): (String, String) = (arg(&args, "from")?, arg(&args, "to")?);
                json(&s.rename_group(&from, &to)?)
            }
            "order_groups" => json(&s.order_groups(&arg::<Vec<i64>>(&args, "ids")?)?),
            "delete_group" => {
                let path: String = arg(&args, "path")?;
                let subgroups = arg(&args, "subgroups")?;
                json(&actions::delete_group(s, &covers, &path, subgroups)?)
            }
            "set_on_shelf" => {
                let shelf = arg(&args, "shelfId")?;
                json(&s.set_on_shelf(shelf, &hash()?, arg(&args, "on")?)?)
            }
            "change_shelves" => {
                let hashes: Vec<String> = arg(&args, "hashes")?;
                json(&s.change_shelves(&hashes, arg(&args, "add")?, arg(&args, "remove")?)?)
            }
            "tier_lists" => json(&s.tiers()?),
            "create_tier_list" => json(&s.create_tier_list(&arg::<String>(&args, "name")?, now)?),
            "rename_tier_list" => {
                let (id, name): (String, String) = (arg(&args, "id")?, arg(&args, "name")?);
                json(&s.rename_tier_list(&id, &name)?)
            }
            "change_tier_row" => {
                let (id, row): (String, i64) = (arg(&args, "id")?, arg(&args, "row")?);
                let name: Option<String> = arg(&args, "name")?;
                json(&s.change_tier_row(&id, row, name.as_deref(), arg(&args, "colour")?)?)
            }
            "delete_tier_list" => json(&s.delete_tier_list(&arg::<String>(&args, "id")?)?),
            "add_to_tier_list" => {
                let id: String = arg(&args, "id")?;
                json(&s.add_to_tier_list(&id, &arg::<Vec<String>>(&args, "hashes")?)?)
            }
            "place_tier_book" => {
                let id: String = arg(&args, "id")?;
                let before: Option<String> = arg(&args, "before")?;
                json(&s.place_tier_book(&id, &hash()?, arg(&args, "row")?, before.as_deref())?)
            }
            "remove_from_tier_list" => {
                json(&s.remove_from_tier_list(&arg::<String>(&args, "id")?, &hash()?)?)
            }
            "covers_to_render" => json(&s.covers_to_render()?),
            "mark_no_cover" => json(&s.mark_cover_failed(&hash()?)?),
            "reset_custom_cover" => json(&actions::reset_custom_cover(s, &covers, &hash()?)?),
            "delete_book" => json(&actions::delete_book(s, &covers, &hash()?, now)?),
            "note_open" => {
                let error: Option<String> = arg(&args, "error")?;
                json(&actions::note_open(s, &hash()?, error.as_deref(), now)?)
            }
            "dismiss_failure" => json(&s.dismiss_failure(arg(&args, "id")?)?),
            other => Err(Error::Internal(format!(
                "the web library has no command {other}"
            ))),
        }
    }

    fn store(&self) -> Result<std::sync::MutexGuard<'_, Store>> {
        self.store
            .lock()
            .map_err(|_| Error::Internal("book store lock poisoned".into()))
    }

    /// Reads which book a file is. Refuses one that is no book by its name.
    pub fn look(&self, file: &mut dyn ReadSeek, name: &str) -> Result<String> {
        file_info_of(name, 0, 0)?;
        let hash = partial_md5_of(&mut &mut *file)?;
        let known = self.store()?.present_paths(&hash)?.into_iter().next();
        json(&Look { hash, known })
    }

    /// Adds a book whose file the worker has written. `stat`: size, and
    /// modified time in Unix ms. A book whose file was lost gets its old
    /// path back.
    pub fn add(
        &mut self,
        file: Box<dyn ReadSeek>,
        name: &str,
        stat: (i64, i64),
        hash: &str,
        now: i64,
    ) -> Result<String> {
        let info = file_info_of(name, stat.0, stat.1)?;
        let path = {
            let s = self.store()?;
            match s.files_of(hash)?.into_iter().next() {
                Some(lost) => lost.path,
                None => free_path(&s, &info.name)?,
            }
        };
        scan::add_file(&self.store, &self.cached, file, &info, &path, hash, now)?;
        let s = self.store()?;
        s.upsert_file(&path, hash, Some(self.folder), info.size, info.mtime, now)?;
        json(&entry(&s, hash)?)
    }

    /// Checks the kept file of a book that is being opened, as `read_book`
    /// does in the apps. `file` None: the browser no longer has it.
    pub fn opened<R: ReadSeek>(
        &mut self,
        hash: &str,
        file: Option<&mut R>,
        record: bool,
        now: i64,
    ) -> Result<()> {
        let s = self.store()?;
        let book = entry(&s, hash)?;
        let Some(file) = file else {
            s.set_file_missing(&book.path, true)?;
            return Err(Error::Missing(book.file_name));
        };
        if partial_md5_of(file)? != hash {
            return Err(Error::Changed(book.file_name));
        }
        if record {
            s.touch_book(hash, now)?;
        }
        Ok(())
    }

    pub fn save_cover(&mut self, hash: &str, image: &[u8], custom: bool, now: i64) -> Result<i64> {
        if !covers::is_valid_hash(hash) {
            return Err(Error::Internal("save_cover needs a valid hash".into()));
        }
        let jpeg = actions::make_cover(image)?;
        let covers = actions::Covers {
            cached: &self.cached,
            custom: &self.custom,
        };
        actions::store_cover(&*self.store()?, &covers, hash, &jpeg, custom, now)
    }

    /// The cover changes since the last call, in the order they were made.
    pub fn cover_changes(&mut self) -> Vec<CoverChange> {
        let mut all = self.cached.waiting.take();
        all.append(&mut self.custom.waiting.take());
        all
    }
}

fn entry(s: &Store, hash: &str) -> Result<BookEntry> {
    s.book(hash)?
        .ok_or_else(|| Error::UnknownBook(hash.to_owned()))
}

/// Where a new book goes: two books with one name both stay.
fn free_path(s: &Store, name: &str) -> Result<String> {
    let taken: std::collections::HashSet<String> = s
        .library_files()?
        .into_iter()
        .map(|f| f.file.path)
        .collect();
    let free = free_name(name, |n| taken.contains(&format!("{FOLDER}{n}")));
    Ok(format!("{FOLDER}{free}"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use readmax_core::library::meta::{testing_fb2, testing_png};
    use serde_json::json;
    use std::io::Cursor;

    fn library() -> Library {
        Library::open(Path::new(":memory:"), |_| false, 1).unwrap()
    }

    fn book(text: &str) -> Vec<u8> {
        let mut bytes = testing_fb2(&testing_png()).into_bytes();
        bytes.extend(format!("<!-- {text} -->").bytes());
        bytes
    }

    impl Library {
        fn ask(&mut self, command: &str, args: Value) -> Value {
            let answer = self.call(command, &args.to_string(), 100);
            serde_json::from_str(&answer.unwrap_or_else(|e| panic!("{command}: {e}"))).unwrap()
        }

        fn look_at(&self, bytes: &[u8], name: &str) -> Value {
            let look = self.look(&mut Cursor::new(bytes), name).unwrap();
            serde_json::from_str(&look).unwrap()
        }

        /// Adds a book as the worker does, and returns its entry.
        fn put(&mut self, bytes: &[u8], name: &str) -> Value {
            let hash = self.look_at(bytes, name)["hash"].clone();
            let file = Box::new(Cursor::new(bytes.to_vec()));
            let stat = (bytes.len() as i64, 7);
            let entry = self.add(file, name, stat, hash.as_str().unwrap(), 50);
            serde_json::from_str(&entry.unwrap()).unwrap()
        }
    }

    #[test]
    fn an_unknown_command_is_an_error_with_its_name() {
        let error = library().call("fly", "{}", 1).unwrap_err().to_string();
        assert!(error.contains("fly"), "{error}");
    }

    #[test]
    fn a_wrong_argument_is_named() {
        let error = library()
            .call("set_tags", r#"{"hash":"a","tags":5}"#, 1)
            .unwrap_err()
            .to_string();
        assert!(error.contains("\"tags\""), "{error}");
    }

    #[test]
    fn a_book_has_its_metadata_and_cover_and_is_in_the_browsers_folder() {
        let mut lib = library();
        let entry = lib.put(&book("a"), "Dune.fb2");
        assert_eq!(entry["path"], "browser:/Dune.fb2");
        assert_eq!(entry["fileName"], "Dune.fb2");
        assert_eq!(
            (&entry["copies"], &entry["addedAt"]),
            (&json!(1), &json!(50))
        );
        assert!(entry["title"].is_string(), "{entry}");
        assert!(entry["coverVersion"].as_i64().unwrap() > 0, "{entry}");
        let covers = lib.cover_changes();
        assert_eq!(covers.len(), 1);
        assert_eq!(
            (covers[0].folder, covers[0].key.as_str()),
            ("covers", entry["hash"].as_str().unwrap())
        );
        assert!(covers[0].jpeg.is_some());
        assert_eq!(lib.cover_changes(), [], "asked twice");
        assert_eq!(lib.ask("library_folders", json!({}))[0]["books"], 1);
    }

    #[test]
    fn two_books_with_one_name_both_stay() {
        let mut lib = library();
        lib.put(&book("a"), "Dune.fb2");
        let second = lib.put(&book("b"), "Dune.fb2");
        assert_eq!(second["path"], "browser:/Dune (2).fb2");
        assert_eq!(
            lib.ask("library_books", json!({}))
                .as_array()
                .unwrap()
                .len(),
            2
        );
    }

    #[test]
    fn a_file_that_is_no_book_is_refused_by_its_name() {
        let error = library()
            .look(&mut Cursor::new(b"hi"), "notes.txt")
            .unwrap_err();
        assert!(error.to_string().contains("notes.txt"));
    }

    #[test]
    fn a_book_whose_file_is_gone_is_missing_until_it_is_added_again() {
        let mut lib = library();
        let bytes = book("a");
        let entry = lib.put(&bytes, "Dune.fb2");
        let hash = entry["hash"].as_str().unwrap();
        assert_eq!(lib.look_at(&bytes, "Copy.fb2")["known"], entry["path"]);

        let gone: Option<&mut Cursor<Vec<u8>>> = None;
        let error = lib.opened(hash, gone, true, 60).unwrap_err().to_string();
        assert!(error.contains("missing: Dune.fb2"), "{error}");
        assert_eq!(lib.ask("library_books", json!({}))[0]["copies"], 0);
        assert_eq!(lib.look_at(&bytes, "Copy.fb2")["known"], Value::Null);

        // It gets its old place back, under the old name.
        let back = lib.put(&bytes, "Copy.fb2");
        assert_eq!(
            (&back["path"], &back["copies"]),
            (&entry["path"], &json!(1))
        );
    }

    #[test]
    fn opening_checks_the_file_and_notes_the_time() {
        let mut lib = library();
        let bytes = book("a");
        let entry = lib.put(&bytes, "Dune.fb2");
        let hash = entry["hash"].as_str().unwrap();
        lib.opened(hash, Some(&mut Cursor::new(&bytes)), false, 60)
            .unwrap();
        assert_eq!(lib.ask("recent_books", json!({"limit": 5})), json!([]));
        lib.opened(hash, Some(&mut Cursor::new(&bytes)), true, 60)
            .unwrap();
        assert_eq!(
            lib.ask("recent_books", json!({"limit": 5}))[0]["lastOpened"],
            60
        );
        let error = lib.opened(hash, Some(&mut Cursor::new(b"other")), true, 70);
        assert!(matches!(error, Err(Error::Changed(_))));
    }

    /// The arguments are those the page sends (src/library/library.ts and
    /// books.ts), and the answers those it reads.
    #[test]
    fn the_pages_commands_work_as_in_the_apps() {
        let mut lib = library();
        let entry = lib.put(&book("a"), "Dune.fb2");
        let hash = &entry["hash"];
        let locator = json!({"kind": "page", "index": 3, "total": 12, "fraction": 0.25});
        lib.ask("save_position", json!({"hash": hash, "locator": locator}));
        assert_eq!(
            lib.ask("get_position", json!({"hash": hash})),
            json!({"locator": locator, "updatedAt": 100, "device": null})
        );
        let mark = json!({"id": "m1", "hash": hash, "kind": "bookmark", "locator": locator,
            "chapter": null, "text": null, "createdAt": 5, "updatedAt": 5, "deleted": false});
        assert_eq!(
            lib.ask("save_marks", json!({"marks": [mark]})),
            json!([hash])
        );
        assert_eq!(lib.ask("book_marks", json!({"hash": hash}))[0]["id"], "m1");

        let shelf = lib.ask("create_shelf", json!({"name": "Fiction/Space"}));
        lib.ask(
            "set_on_shelf",
            json!({"shelfId": shelf["id"], "hash": hash, "on": true}),
        );
        lib.ask(
            "change_shelves",
            json!({"hashes": [hash], "add": shelf["id"], "remove": null}),
        );
        lib.ask("order_groups", json!({"ids": [shelf["id"]]}));
        lib.ask("rename_group", json!({"from": "Fiction", "to": "Novels"}));
        lib.ask("set_tags", json!({"hash": hash, "tags": ["sand"]}));
        lib.ask(
            "set_series",
            json!({"hash": hash, "series": " Dune ", "index": 1.0}),
        );
        lib.ask(
            "set_read_mark",
            json!({"hashes": [hash], "mark": "finished"}),
        );
        lib.ask(
            "set_favourite",
            json!({"hashes": [hash], "favourite": true}),
        );
        lib.ask(
            "set_book_meta",
            json!({"hash": hash, "title": "Dune", "author": "Herbert"}),
        );
        lib.ask("set_book_title", json!({"hash": hash, "title": "My Dune"}));
        let now = lib.ask("library_books", json!({}))[0].clone();
        assert_eq!(now["shelves"], json!([shelf["id"]]));
        assert_eq!(now["tags"], json!(["sand"]));
        assert_eq!(
            (&now["series"], &now["seriesIndex"]),
            (&json!("Dune"), &json!(1.0))
        );
        assert_eq!(
            (&now["readMark"], &now["favourite"]),
            (&json!("finished"), &json!(true))
        );
        assert_eq!(
            (&now["title"], &now["customTitle"]),
            (&json!("Dune"), &json!("My Dune"))
        );
        assert_eq!(now["author"], "Herbert");
        let names = lib.ask("list_shelves", json!({}));
        assert!(names.to_string().contains("Novels/Space"), "{names}");
        lib.ask("delete_group", json!({"path": "Novels", "subgroups": true}));
        assert_eq!(lib.ask("list_shelves", json!({})), json!([]));

        lib.ask("note_open", json!({"hash": hash, "error": "bad file"}));
        let problems = lib.ask("library_problems", json!({}));
        assert_eq!(problems["failures"][0]["message"], "bad file");
        lib.ask(
            "dismiss_failure",
            json!({"id": problems["failures"][0]["id"]}),
        );
        assert_eq!(
            lib.ask("library_problems", json!({}))["failures"],
            json!([])
        );
        assert_eq!(
            lib.ask("book_files", json!({"hash": hash}))[0]["path"],
            entry["path"]
        );
        assert_eq!(lib.ask("library_files", json!({}))[0]["hash"], *hash);
        lib.ask("mark_no_cover", json!({"hash": hash}));
        assert_eq!(lib.ask("covers_to_render", json!({})), json!([]));
    }

    /// The arguments are those src/tiers/api.ts sends.
    #[test]
    fn tier_lists_work_as_in_the_apps() {
        let mut lib = library();
        let hash = &lib.put(&book("a"), "Dune.fb2")["hash"];
        let list = lib.ask("create_tier_list", json!({"name": "Fantasy"}));
        let id = &list["id"];
        assert_eq!(
            lib.ask("add_to_tier_list", json!({"id": id, "hashes": [hash]})),
            1
        );
        lib.ask(
            "place_tier_book",
            json!({"id": id, "hash": hash, "row": 1, "before": null}),
        );
        lib.ask("rename_tier_list", json!({"id": id, "name": "Best"}));
        for change in [
            json!({"id": id, "row": 1, "name": "Loved", "colour": null}),
            json!({"id": id, "row": 1, "name": null, "colour": 6}),
        ] {
            lib.ask("change_tier_row", change);
        }
        lib.ask("delete_book", json!({"hash": hash}));
        let now = lib.ask("tier_lists", json!({}));
        assert_eq!(now["lists"][0]["name"], "Best");
        assert_eq!(
            now["lists"][0]["rows"][0],
            json!({"id": 1, "name": "Loved", "colour": 6})
        );
        let entry = &now["books"][0];
        assert_eq!((&entry["hash"], &entry["row"]), (hash, &json!(1)));
        lib.ask("remove_from_tier_list", json!({"id": id, "hash": hash}));
        assert_eq!(lib.ask("tier_lists", json!({}))["books"], json!([]));
        lib.ask("delete_tier_list", json!({"id": id}));
        assert_eq!(lib.ask("tier_lists", json!({}))["lists"], json!([]));
    }

    #[test]
    fn covers_are_handed_to_the_worker_and_go_with_the_book() {
        let mut lib = library();
        let entry = lib.put(&book("a"), "Dune.fb2");
        let hash = entry["hash"].as_str().unwrap();
        lib.cover_changes();
        let version = lib.save_cover(hash, &testing_png(), true, 60).unwrap();
        let key = format!("{hash}-{version}");
        let saved = lib.cover_changes();
        assert_eq!(
            (saved[0].folder, saved[0].key.as_str()),
            ("custom", key.as_str())
        );
        lib.ask("delete_book", json!({"hash": hash}));
        let gone: Vec<_> = lib
            .cover_changes()
            .into_iter()
            .map(|c| (c.folder, c.key, c.jpeg))
            .collect();
        assert_eq!(
            gone,
            [("covers", hash.to_owned(), None), ("custom", key, None)]
        );
        assert_eq!(lib.ask("library_books", json!({})), json!([]));
        // Adding it by hand brings it back, also after a delete.
        lib.put(&book("a"), "Dune.fb2");
        assert_eq!(
            lib.ask("library_books", json!({}))
                .as_array()
                .unwrap()
                .len(),
            1
        );
    }
}
