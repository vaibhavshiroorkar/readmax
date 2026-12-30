//! Preview and import of one watched folder.
//!
//! Import is incremental: a file whose size and modified time match the last
//! scan is not read again. New or changed files are hashed, their metadata and
//! cover read, and PDFs with too few pages are recorded as skipped. Known files
//! that vanished are flagged missing, never dropped.

use super::covers::{self, CoverFiles};
use super::meta::{self, BookMeta, MetaError, ReadSeek};
use super::models::Folder;
use super::rules::{Reason, Rules};
use super::series;
use super::source;
use super::walk::{Found, walk};
use crate::books::formats::{FileInfo, file_info};
use crate::books::hash::partial_md5;
use crate::books::models::BookEntry;
use crate::error::{Error, Result};
use crate::store::{FailedFile, FileState, ImportedMeta, Store};
use serde::Serialize;
use std::collections::{BTreeMap, HashMap, HashSet};
use std::path::Path;
use std::sync::Mutex;

/// What an import of a folder would do, without reading any book file.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Preview {
    pub path: String,
    pub by_format: BTreeMap<String, usize>,
    pub new: usize,
    pub changed: usize,
    pub unchanged: usize,
    /// Known files that are no longer there.
    pub gone: usize,
    pub skipped: Vec<SkipGroup>,
    pub warnings: Vec<String>,
    /// PDFs are also checked for page count, which needs the file read, so
    /// that rule applies during the import.
    pub min_pdf_pages: u32,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SkipGroup {
    pub reason: Reason,
    pub count: usize,
    /// Up to three paths, relative to the folder.
    pub examples: Vec<String>,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportReport {
    pub folder_id: i64,
    pub added: usize,
    pub updated: usize,
    pub unchanged: usize,
    pub missing: usize,
    pub skipped_pages: usize,
    /// Files that were imported without metadata or skipped, with the reason.
    pub problems: Vec<String>,
}

fn relative(root: &Path, path: &str) -> String {
    Path::new(path)
        .strip_prefix(root)
        .map(|p| p.display().to_string())
        .unwrap_or_else(|_| path.to_owned())
}

fn unchanged(known: Option<&FileState>, f: &Found) -> bool {
    known.is_some_and(|k| k.size == f.size && k.mtime == f.mtime)
}

pub fn preview(root: &str, rules: &Rules, known: &HashMap<String, FileState>) -> Result<Preview> {
    let logical_root = source::logical(root);
    let w = walk(root, rules).map_err(|e| Error::Internal(format!("bad rule: {e}")))?;
    let mut p = Preview {
        path: root.to_owned(),
        by_format: BTreeMap::new(),
        new: 0,
        changed: 0,
        unchanged: 0,
        gone: 0,
        skipped: Vec::new(),
        warnings: w.warnings,
        min_pdf_pages: rules.min_pdf_pages,
    };
    let seen: HashSet<&str> = w.found.iter().map(|f| f.path.as_str()).collect();
    for f in &w.found {
        *p.by_format.entry(f.format.clone()).or_default() += 1;
        match known.get(&f.path) {
            None => p.new += 1,
            k if unchanged(k, f) => p.unchanged += 1,
            _ => p.changed += 1,
        }
    }
    p.gone = known
        .iter()
        .filter(|(path, k)| !k.missing && !seen.contains(path.as_str()))
        .count();

    let mut groups: Vec<SkipGroup> = Vec::new();
    for s in w.skipped {
        let shown = relative(&logical_root, &s.path) + if s.is_dir { "/" } else { "" };
        match groups.iter_mut().find(|g| g.reason == s.reason) {
            Some(g) => {
                g.count += 1;
                if g.examples.len() < 3 {
                    g.examples.push(shown);
                }
            }
            None => groups.push(SkipGroup {
                reason: s.reason,
                count: 1,
                examples: vec![shown],
            }),
        }
    }
    groups.sort_by_key(|g| std::cmp::Reverse(g.count));
    p.skipped = groups;
    Ok(p)
}

fn lock(store: &Mutex<Store>) -> Result<std::sync::MutexGuard<'_, Store>> {
    store
        .lock()
        .map_err(|_| Error::Internal("book store lock poisoned".into()))
}

/// Scans a folder into the store. `progress(done, total)` is called per file.
pub fn import(
    store: &Mutex<Store>,
    folder: &Folder,
    rules: &Rules,
    cover_files: &dyn CoverFiles,
    now: i64,
    mut progress: impl FnMut(usize, usize),
) -> Result<ImportReport> {
    if !source::is_folder(&folder.path) {
        return Err(Error::Missing(folder.path.clone()));
    }
    let root = source::logical(&folder.path);
    let root = root.as_path();
    let w = walk(&folder.path, rules).map_err(|e| Error::Internal(format!("bad rule: {e}")))?;
    let (known, skipped) = {
        let s = lock(store)?;
        (s.folder_files(folder.id)?, s.skipped_files(folder.id)?)
    };
    let mut report = ImportReport {
        folder_id: folder.id,
        problems: w.warnings,
        ..Default::default()
    };

    // Book file names per folder, for series guesses from names.
    let mut siblings: HashMap<&Path, Vec<&str>> = HashMap::new();
    for f in &w.found {
        let p = f.logical.as_path();
        if let (Some(dir), Some(name)) = (p.parent(), p.file_name().and_then(|n| n.to_str())) {
            siblings.entry(dir).or_default().push(name);
        }
    }

    let total = w.found.len();
    let mut hashes: Vec<(&Found, String)> = Vec::with_capacity(total);
    for (i, f) in w.found.iter().enumerate() {
        progress(i, total);
        let k = known.get(&f.path);
        if unchanged(k, f) && k.is_some_and(|k| k.meta_done) {
            let k = k.expect("unchanged implies known");
            if k.missing {
                lock(store)?.set_file_missing(&f.path, false)?;
            }
            report.unchanged += 1;
            hashes.push((f, k.hash.clone()));
            continue;
        }
        if skipped.get(&f.path) == Some(&(f.size, f.mtime)) {
            report.skipped_pages += 1;
            continue;
        }
        match import_file(store, folder, rules, cover_files, f, now, &mut report) {
            Ok(Some(hash)) => {
                if k.is_some() {
                    report.updated += 1;
                } else {
                    report.added += 1;
                }
                hashes.push((f, hash));
                lock(store)?.clear_failed_file(&f.path)?;
            }
            Ok(None) => lock(store)?.clear_failed_file(&f.path)?,
            Err(e) => {
                let shown = relative(root, &f.logical.to_string_lossy());
                lock(store)?.note_failed_file(
                    &FailedFile {
                        path: &f.path,
                        folder_id: Some(folder.id),
                        name: &shown,
                        message: &e.to_string(),
                        size: f.size,
                        mtime: f.mtime,
                    },
                    now,
                )?;
                report.problems.push(format!("{shown}: {e}"));
            }
        }
    }
    progress(total, total);

    let s = lock(store)?;
    // Guesses depend on the other files in the folder, so redo them every scan.
    for (f, hash) in &hashes {
        let p = f.logical.as_path();
        let dir = p.parent().unwrap_or(root);
        let name = p.file_name().and_then(|n| n.to_str()).unwrap_or_default();
        let folder_name = (dir != root)
            .then(|| dir.file_name().and_then(|n| n.to_str()))
            .flatten();
        let guess = series::guess(name, siblings.get(dir).map_or(&[][..], |v| v), folder_name);
        s.set_guessed_series(hash, guess.as_ref())?;
    }
    let seen: HashSet<&str> = w.found.iter().map(|f| f.path.as_str()).collect();
    for (path, k) in &known {
        if !k.missing && !seen.contains(path.as_str()) {
            s.set_file_missing(path, true)?;
            report.missing += 1;
        }
    }
    for path in skipped.keys().filter(|p| !seen.contains(p.as_str())) {
        s.remove_skipped_file(path)?;
    }
    for path in s.failed_files_in(folder.id)? {
        if !seen.contains(path.as_str()) {
            s.clear_failed_file(&path)?;
        }
    }
    covers::remove_pruned(cover_files, &s.prune_orphans()?);
    s.set_folder_scanned(folder.id, now)?;
    Ok(report)
}

/// Hashes and records a file unless the user deleted it or a rule excludes it.
fn import_file(
    store: &Mutex<Store>,
    folder: &Folder,
    rules: &Rules,
    cover_files: &dyn CoverFiles,
    f: &Found,
    now: i64,
    report: &mut ImportReport,
) -> Result<Option<String>> {
    let path = Path::new(&f.path);
    let hash = partial_md5(path)?;
    let label = f.logical.display().to_string();
    let needs_meta = {
        let s = lock(store)?;
        if s.book_was_deleted(&hash)? {
            return Ok(None);
        }
        s.needs_meta(&hash)?
    };
    let mut meta = BookMeta::default();
    if needs_meta {
        meta = noting(
            meta::read_meta(path, &f.format),
            &label,
            &mut report.problems,
        );
        if f.format == "pdf"
            && rules.min_pdf_pages > 0
            && meta
                .page_count
                .is_some_and(|n| n < i64::from(rules.min_pdf_pages))
        {
            let reason = serde_json::to_string(&Reason::PdfTooFewPages {
                min: rules.min_pdf_pages,
            })
            .map_err(|e| Error::Internal(e.to_string()))?;
            lock(store)?.add_skipped_file(&f.path, folder.id, f.size, f.mtime, &reason)?;
            report.skipped_pages += 1;
            return Ok(None);
        }
    }
    let thumb = meta.cover.as_deref().map(covers::thumbnail);

    let s = lock(store)?;
    if s.book_was_deleted(&hash)? {
        return Ok(None);
    }
    s.ensure_book(&hash, &f.format, now)?;
    s.upsert_file(&f.path, &hash, Some(folder.id), f.size, f.mtime, now)?;
    if needs_meta {
        save_meta(
            &s,
            cover_files,
            &hash,
            &f.format,
            meta,
            thumb,
            now,
            &label,
            &mut report.problems,
        )?;
    }
    Ok(Some(hash))
}

/// A book's metadata, as it was read. A book whose metadata cannot be read is
/// still imported under its file name, since the reader may open it anyway.
fn noting(
    read: std::result::Result<BookMeta, MetaError>,
    label: &str,
    problems: &mut Vec<String>,
) -> BookMeta {
    read.unwrap_or_else(|e| {
        problems.push(format!("{label}: no metadata: {e}"));
        BookMeta::default()
    })
}

type Thumbnail = Option<std::result::Result<Vec<u8>, image::ImageError>>;

#[allow(clippy::too_many_arguments)]
fn save_meta(
    s: &Store,
    cover_files: &dyn CoverFiles,
    hash: &str,
    format: &str,
    meta: BookMeta,
    thumb: Thumbnail,
    now: i64,
    label: &str,
    problems: &mut Vec<String>,
) -> Result<()> {
    s.apply_meta(
        hash,
        &ImportedMeta {
            title: meta.title,
            author: (!meta.authors.is_empty()).then(|| meta.authors.join(", ")),
            series: meta.series.as_ref().map(|x| x.name.clone()),
            series_index: meta.series.as_ref().and_then(|x| x.index),
            series_source: meta.series.as_ref().map(|x| x.source),
            page_count: meta.page_count,
        },
    )?;
    match thumb {
        Some(Ok(jpeg)) => {
            cover_files.save(hash, &jpeg)?;
            s.set_cover_version(hash, now)?;
        }
        Some(Err(e)) => {
            problems.push(format!("{label}: bad cover: {e}"));
            s.set_cover_version(hash, -2)?;
        }
        // PDF covers always come from the WebView. Other files get a fallback.
        None if format != "pdf" => s.set_cover_version(hash, -2)?,
        None => {}
    }
    Ok(())
}

/// Which book `fill_meta` fills.
struct Filling<'a> {
    hash: &'a str,
    path: &'a str,
    format: &'a str,
}

/// Stores metadata and cover for a book that still needs them. `read` is
/// called only then, with the store unlocked.
fn fill_meta(
    store: &Mutex<Store>,
    cover_files: &dyn CoverFiles,
    book: &Filling,
    read: impl FnOnce() -> std::result::Result<BookMeta, MetaError>,
    now: i64,
    problems: &mut Vec<String>,
) -> Result<()> {
    if !lock(store)?.needs_meta(book.hash)? {
        return Ok(());
    }
    let label = source::logical(book.path).display().to_string();
    let meta = noting(read(), &label, problems);
    let thumb = meta.cover.as_deref().map(covers::thumbnail);
    let s = lock(store)?;
    if s.book_was_deleted(book.hash)? {
        return Ok(());
    }
    save_meta(
        &s,
        cover_files,
        book.hash,
        book.format,
        meta,
        thumb,
        now,
        &label,
        problems,
    )
}

/// Adds a picked file with its metadata and cover, without recording a read.
pub fn import_single(
    store: &Mutex<Store>,
    cover_files: &dyn CoverFiles,
    path: &str,
    hash: &str,
    now: i64,
) -> Result<BookEntry> {
    let info = file_info(Path::new(path))?;
    let read = || meta::read_meta(Path::new(path), &info.format);
    add(store, cover_files, read, &info, path, hash, now)
}

/// `import_single` for a file that is open already. `path` is what the
/// library calls it.
pub fn add_file(
    store: &Mutex<Store>,
    cover_files: &dyn CoverFiles,
    file: Box<dyn ReadSeek>,
    info: &FileInfo,
    path: &str,
    hash: &str,
    now: i64,
) -> Result<BookEntry> {
    let read = || meta::read_meta_from(file, &info.format);
    add(store, cover_files, read, info, path, hash, now)
}

fn add(
    store: &Mutex<Store>,
    cover_files: &dyn CoverFiles,
    read: impl FnOnce() -> std::result::Result<BookMeta, MetaError>,
    info: &FileInfo,
    path: &str,
    hash: &str,
    now: i64,
) -> Result<BookEntry> {
    {
        let s = lock(store)?;
        s.upsert_book(hash, path, &info.format, info.size, info.mtime, now)?;
        if source::is_content(path) {
            s.set_file_name(path, &info.name)?;
        }
        s.allow_book_import(hash)?;
    }
    let mut problems = Vec::new();
    let book = Filling {
        hash,
        path,
        format: &info.format,
    };
    fill_meta(store, cover_files, &book, read, now, &mut problems)?;
    for p in problems {
        log::warn!("{p}");
    }
    lock(store)?
        .book(hash)?
        .ok_or_else(|| Error::Internal(format!("book {hash} vanished while it was added")))
}

/// Reads metadata for books opened on their own before Readmax read it for
/// them. Returns how many it read and the problems found.
pub fn fill_loose_books(
    store: &Mutex<Store>,
    cover_files: &dyn CoverFiles,
    now: i64,
) -> Result<(usize, Vec<String>)> {
    let loose = lock(store)?.loose_books_needing_meta()?;
    let count = loose.len();
    let mut problems = Vec::new();
    for (hash, path, format) in loose {
        let book = Filling {
            hash: &hash,
            path: &path,
            format: &format,
        };
        let read = || meta::read_meta(Path::new(&path), &format);
        if let Err(e) = fill_meta(store, cover_files, &book, read, now, &mut problems) {
            problems.push(format!("{}: {e}", source::logical(&path).display()));
        }
    }
    Ok((count, problems))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::library::covers::CoverDir;
    use crate::library::meta::testing_pdf as pdf;
    use crate::library::meta::testing_zip as write_zip;

    fn write_books(books: &Path) {
        std::fs::create_dir_all(books.join("Saga")).unwrap();
        write_zip(
            &books.join("Saga/Saga 01.cbz"),
            &[("1.png", &crate::library::meta::testing_png())],
        );
        write_zip(&books.join("Saga/Saga 02.cbz"), &[("1.png", b"x")]);
        pdf(&books.join("Real Book.pdf"), 40);
        pdf(&books.join("Boarding pass.pdf"), 1);
    }

    /// A browser has a picked file's bytes and no path. The book must be the
    /// same one all the same.
    #[test]
    fn a_book_added_from_bytes_equals_one_added_from_a_path() {
        let dir = tempfile::tempdir().unwrap();
        let png = crate::library::meta::testing_png();
        let file = |name: &str| dir.path().join(name);
        write_zip(&file("b.cbz"), &[("1.png", png.as_slice())]);
        write_zip(&file("no-cover.cbz"), &[("1.png", b"x")]);
        write_zip(&file("broken.epub"), &[("a.txt", b"x")]);
        pdf(&file("b.pdf"), 3);
        let fb2 = crate::library::meta::testing_fb2(&png);
        std::fs::write(file("b.fb2"), fb2).unwrap();
        let mobi = crate::library::meta::testing_mobi("Emma", "Austen", Some(&png), 0);
        std::fs::write(file("b.mobi"), mobi).unwrap();

        for name in [
            "b.cbz",
            "no-cover.cbz",
            "broken.epub",
            "b.pdf",
            "b.fb2",
            "b.mobi",
        ] {
            let path = file(name).display().to_string();
            let hash = partial_md5(Path::new(&path)).unwrap();
            let add = |kind: &str| {
                let store = Mutex::new(Store::in_memory().unwrap());
                let covers = dir.path().join(format!("{kind}-{name}"));
                let covers_dir = CoverDir(&covers);
                let book = if kind == "path" {
                    import_single(&store, &covers_dir, &path, &hash, 9)
                } else {
                    let bytes = std::io::Cursor::new(std::fs::read(&path).unwrap());
                    let info = file_info(Path::new(&path)).unwrap();
                    add_file(&store, &covers_dir, Box::new(bytes), &info, &path, &hash, 9)
                };
                (
                    book.unwrap(),
                    std::fs::read(covers::path(&covers, &hash)).ok(),
                )
            };
            let from_path = add("path");
            assert_eq!(from_path.0.copies, 1, "{name}");
            assert_eq!(add("bytes"), from_path, "{name}");
        }
    }

    #[test]
    fn a_pruned_books_cached_cover_goes_with_it() {
        let dir = tempfile::tempdir().unwrap();
        let books = dir.path().join("Books");
        std::fs::create_dir_all(&books).unwrap();
        let png = crate::library::meta::testing_png();
        let covers = dir.path().join("covers");
        let store = Mutex::new(Store::in_memory().unwrap());
        let folder = store
            .lock()
            .unwrap()
            .add_folder(books.to_str().unwrap(), 1)
            .unwrap();
        let scan = |now| {
            import(
                &store,
                &folder,
                &Rules::default(),
                &CoverDir(&covers),
                now,
                |_, _| {},
            )
            .unwrap()
        };
        let hashes = || -> Vec<String> {
            let books = store.lock().unwrap().all_books().unwrap();
            books.into_iter().map(|b| b.hash).collect()
        };
        write_zip(&books.join("a.cbz"), &[("1.png", &png)]);
        scan(1);
        let old = hashes().remove(0);
        assert!(covers::path(&covers, &old).is_file());

        // Other bytes in the same file: a new book, and the old one is pruned.
        write_zip(&books.join("a.cbz"), &[("1.png", &png), ("2.png", &png)]);
        scan(2);
        let new = hashes();
        assert_eq!(new.len(), 1);
        assert_ne!(new[0], old);
        assert!(!covers::path(&covers, &old).exists());
        assert!(covers::path(&covers, &new[0]).is_file());
    }

    #[test]
    fn imports_kindle_and_fictionbook_books_with_metadata() {
        use crate::library::meta::{testing_fb2, testing_mobi, testing_png};
        let dir = tempfile::tempdir().unwrap();
        let books = dir.path().join("Books");
        std::fs::create_dir_all(&books).unwrap();
        let png = testing_png();
        let mobi = testing_mobi("Kindle Alice", "Lewis Carroll", Some(&png), 0);
        std::fs::write(books.join("alice.mobi"), mobi).unwrap();
        let locked = testing_mobi("Locked Book", "Someone", None, 2);
        std::fs::write(books.join("locked.azw3"), locked).unwrap();
        std::fs::write(books.join("alice.fb2"), testing_fb2(&png)).unwrap();
        write_zip(
            &books.join("alice.fbz"),
            &[(
                "alice.fb2",
                testing_fb2(&png).replace("Wonderland", "Zip").as_bytes(),
            )],
        );
        let store = Mutex::new(Store::in_memory().unwrap());
        let folder = store
            .lock()
            .unwrap()
            .add_folder(&books.display().to_string(), 1)
            .unwrap();
        let covers = dir.path().join("covers");

        let r = import(
            &store,
            &folder,
            &Rules::default(),
            &CoverDir(&covers),
            10,
            |_, _| {},
        )
        .unwrap();
        assert_eq!(r.added, 4, "{r:?}");
        assert!(r.problems.is_empty(), "{:?}", r.problems);

        let all = store.lock().unwrap().all_books().unwrap();
        let by_file = |name: &str| all.iter().find(|b| b.file_name == name).unwrap();
        let mobi = by_file("alice.mobi");
        assert_eq!(mobi.format, "mobi");
        assert_eq!(mobi.title.as_deref(), Some("Kindle Alice"));
        assert_eq!(mobi.author.as_deref(), Some("Lewis Carroll"));
        assert!(mobi.cover_version > 0);
        let locked = by_file("locked.azw3");
        assert_eq!(locked.title.as_deref(), Some("Locked Book"));
        assert_eq!(locked.cover_version, -2, "no cover yet");
        let fb2 = by_file("alice.fb2");
        assert_eq!(fb2.title.as_deref(), Some("Alice in Wonderland"));
        assert_eq!(fb2.series.as_deref(), Some("Alice"));
        assert!(fb2.cover_version > 0);
        assert_eq!(by_file("alice.fbz").title.as_deref(), Some("Alice in Zip"));
        // Only the book without a cover record waits for the page to try.
        let pending = store.lock().unwrap().covers_to_render().unwrap();
        assert_eq!(pending, std::slice::from_ref(&locked.hash));
    }

    fn setup() -> (tempfile::TempDir, Mutex<Store>, Folder) {
        let dir = tempfile::tempdir().unwrap();
        let books = dir.path().join("Books");
        write_books(&books);
        let store = Store::in_memory().unwrap();
        let folder = store.add_folder(&books.display().to_string(), 1).unwrap();
        (dir, Mutex::new(store), folder)
    }

    #[test]
    fn preview_counts_without_reading_books() {
        let (_dir, store, folder) = setup();
        let p = preview(&folder.path, &Rules::default(), &HashMap::new()).unwrap();
        assert_eq!(p.by_format.get("cbz"), Some(&2));
        assert_eq!(p.by_format.get("pdf"), Some(&2));
        assert_eq!(p.new, 4);
        assert!(store.lock().unwrap().all_books().unwrap().is_empty());
    }

    #[test]
    fn import_then_rescan_is_incremental() {
        let (dir, store, folder) = setup();
        let covers = dir.path().join("covers");
        let r = import(
            &store,
            &folder,
            &Rules::default(),
            &CoverDir(&covers),
            10,
            |_, _| {},
        )
        .unwrap();
        assert_eq!((r.added, r.skipped_pages), (3, 1), "{r:?}");

        let books = store.lock().unwrap().all_books().unwrap();
        let saga: Vec<_> = books
            .iter()
            .filter(|b| b.series.as_deref() == Some("Saga"))
            .collect();
        assert_eq!(saga.len(), 2);
        assert_eq!(saga[0].series_source.as_deref(), Some("filename"));
        let with_cover = books.iter().find(|b| b.cover_version > 0).unwrap();
        assert!(covers::path(&covers, &with_cover.hash).is_file());
        // The second comic's "cover" is not an image: flagged, not fatal.
        assert!(
            r.problems.iter().any(|p| p.contains("bad cover")),
            "{:?}",
            r.problems
        );
        let pdf = books.iter().find(|b| b.format == "pdf").unwrap();
        assert_eq!(pdf.page_count, Some(40));
        let pending = store.lock().unwrap().covers_to_render().unwrap();
        assert!(pending.contains(&pdf.hash));
        assert_eq!(pending.len(), 2);

        let again = import(
            &store,
            &folder,
            &Rules::default(),
            &CoverDir(&covers),
            20,
            |_, _| {},
        )
        .unwrap();
        assert_eq!(
            (again.added, again.unchanged, again.skipped_pages),
            (0, 3, 1)
        );

        std::fs::remove_file(Path::new(&folder.path).join("Saga/Saga 02.cbz")).unwrap();
        let third = import(
            &store,
            &folder,
            &Rules::default(),
            &CoverDir(&covers),
            30,
            |_, _| {},
        )
        .unwrap();
        assert_eq!(third.missing, 1);
        let books = store.lock().unwrap().all_books().unwrap();
        assert_eq!(books.len(), 3, "missing books stay listed");
        // Saga 01 is alone now, so its filename guess goes away.
        let saga01 = books.iter().find(|b| b.file_name == "Saga 01.cbz").unwrap();
        assert_eq!(saga01.series, None);
    }

    #[test]
    fn deletion_survives_scans_until_the_user_opens_the_file() {
        let (dir, store, folder) = setup();
        let covers = dir.path().join("covers");
        let rules = Rules::default();
        let saga = Path::new(&folder.path).join("Saga");
        let path = saga.join("Saga 01.cbz");
        let copy = saga.join("Copy.cbz");
        std::fs::copy(&path, &copy).unwrap();
        let hash = partial_md5(&path).unwrap();

        import(&store, &folder, &rules, &CoverDir(&covers), 1, |_, _| {}).unwrap();
        {
            let mut s = store.lock().unwrap();
            let book = s.book(&hash).unwrap().unwrap();
            assert_eq!(book.copies, 2);
            let position = crate::books::models::Locator::Page {
                index: 0,
                total: 1,
                fraction: 0.0,
            };
            s.save_position(&hash, &position, 1).unwrap();
            s.delete_book(&hash, 5).unwrap();
            s.delete_book(&hash, 6).unwrap();
            assert!(s.position(&hash).unwrap().is_none());
        }

        let report = import(&store, &folder, &rules, &CoverDir(&covers), 2, |_, _| {}).unwrap();
        assert_eq!(report.added, 0);
        assert!(store.lock().unwrap().book(&hash).unwrap().is_none());
        assert!(path.is_file() && copy.is_file());

        let book =
            import_single(&store, &CoverDir(&covers), path.to_str().unwrap(), &hash, 3).unwrap();
        assert_eq!(book.copies, 1);
        import(&store, &folder, &rules, &CoverDir(&covers), 4, |_, _| {}).unwrap();
        assert_eq!(
            store.lock().unwrap().book(&hash).unwrap().unwrap().copies,
            2
        );
    }

    #[test]
    fn a_rescan_rereads_books_whose_metadata_is_pending() {
        let (dir, store, folder) = setup();
        let covers = dir.path().join("covers");
        let rules = Rules::default();
        import(&store, &folder, &rules, &CoverDir(&covers), 1, |_, _| {}).unwrap();
        let comic = store
            .lock()
            .unwrap()
            .all_books()
            .unwrap()
            .into_iter()
            .find(|b| b.cover_version > 0)
            .unwrap();
        std::fs::remove_file(covers::path(&covers, &comic.hash)).unwrap();
        store.lock().unwrap().forget_meta(&comic.hash).unwrap();

        let again = import(&store, &folder, &rules, &CoverDir(&covers), 2, |_, _| {}).unwrap();
        assert!(covers::path(&covers, &comic.hash).is_file());
        assert_eq!(again.updated, 1, "{again:?}");
    }

    #[test]
    fn books_opened_before_get_their_cover_in_the_background() {
        let (dir, store, _folder) = setup();
        let covers = dir.path().join("covers");
        let path = dir.path().join("old.cbz");
        write_zip(&path, &[("1.png", &crate::library::meta::testing_png())]);
        let path = path.display().to_string();
        let hash = partial_md5(Path::new(&path)).unwrap();
        // How 0.4.4 recorded a book from "Open a file": no metadata read.
        store
            .lock()
            .unwrap()
            .upsert_book(&hash, &path, "cbz", 1, 1, 1)
            .unwrap();

        let (count, problems) = fill_loose_books(&store, &CoverDir(&covers), 3).unwrap();
        assert_eq!(count, 1);
        assert!(problems.is_empty(), "{problems:?}");
        assert!(covers::path(&covers, &hash).is_file());
        assert!(!store.lock().unwrap().needs_meta(&hash).unwrap());
    }

    #[test]
    fn a_book_opened_on_its_own_gets_its_cover() {
        let (dir, store, _folder) = setup();
        let covers = dir.path().join("covers");
        let path = dir.path().join("loose.cbz");
        write_zip(&path, &[("1.png", &crate::library::meta::testing_png())]);
        let path = path.display().to_string();
        let hash = partial_md5(Path::new(&path)).unwrap();

        let book = import_single(&store, &CoverDir(&covers), &path, &hash, 7).unwrap();
        assert!(book.cover_version > 0, "{book:?}");
        assert!(covers::path(&covers, &hash).is_file());
    }

    #[test]
    fn imports_an_android_tree_like_a_folder() {
        let base = crate::library::source::testing::provider().join("scan-test");
        write_books(&base.join("Books"));
        let tree = crate::library::source::testing::tree_uri("scan-test/Books");
        let store = Store::in_memory().unwrap();
        let folder = store.add_folder(&tree, 1).unwrap();
        let store = Mutex::new(store);
        let covers = base.join("covers");

        let p = preview(&tree, &Rules::default(), &HashMap::new()).unwrap();
        assert_eq!((p.new, p.skipped.len()), (4, 0), "{p:?}");

        let r = import(
            &store,
            &folder,
            &Rules::default(),
            &CoverDir(&covers),
            10,
            |_, _| {},
        )
        .unwrap();
        assert_eq!((r.added, r.skipped_pages), (3, 1), "{r:?}");
        let books = store.lock().unwrap().all_books().unwrap();
        let saga01 = books.iter().find(|b| b.file_name == "Saga 01.cbz").unwrap();
        assert_eq!(saga01.series.as_deref(), Some("Saga"));
        assert_eq!(saga01.format, "cbz");
        assert!(saga01.path.starts_with("content://"));
        let pdf = books.iter().find(|b| b.format == "pdf").unwrap();
        assert_eq!(pdf.page_count, Some(40));
        assert!(
            r.problems.iter().all(|p| !p.contains("content://")),
            "{:?}",
            r.problems
        );
    }

    /// A file another program holds open cannot be read. It is listed under
    /// Library problems until a scan reads it, or until it is gone.
    #[cfg(windows)]
    #[test]
    fn a_file_that_cannot_be_read_is_listed_until_it_can() {
        use std::os::windows::fs::OpenOptionsExt;
        let (dir, store, folder) = setup();
        let covers = dir.path().join("covers");
        let rules = Rules::default();
        let path = Path::new(&folder.path).join("Real Book.pdf");
        let scan =
            |now| import(&store, &folder, &rules, &CoverDir(&covers), now, |_, _| {}).unwrap();
        let listed = || store.lock().unwrap().failures().unwrap();
        let held = || {
            std::fs::OpenOptions::new()
                .read(true)
                .share_mode(0)
                .open(&path)
                .unwrap()
        };

        let hold = held();
        scan(1);
        assert_eq!(listed().len(), 1);
        assert_eq!(listed()[0].name, "Real Book.pdf");
        assert_eq!(listed()[0].folder_id, Some(folder.id));
        drop(hold);
        scan(2);
        assert!(listed().is_empty(), "{:?}", listed());
        assert!(
            store
                .lock()
                .unwrap()
                .all_books()
                .unwrap()
                .iter()
                .any(|b| b.file_name == "Real Book.pdf")
        );
    }

    #[test]
    fn a_failed_file_that_is_gone_leaves_the_list() {
        let (dir, store, folder) = setup();
        let gone = Path::new(&folder.path).join("gone.epub");
        store
            .lock()
            .unwrap()
            .note_failed_file(
                &FailedFile {
                    path: &gone.display().to_string(),
                    folder_id: Some(folder.id),
                    name: "gone.epub",
                    message: "x",
                    size: 1,
                    mtime: 1,
                },
                1,
            )
            .unwrap();
        let covers = dir.path().join("covers");
        import(
            &store,
            &folder,
            &Rules::default(),
            &CoverDir(&covers),
            2,
            |_, _| {},
        )
        .unwrap();
        assert!(store.lock().unwrap().failures().unwrap().is_empty());
    }
}
