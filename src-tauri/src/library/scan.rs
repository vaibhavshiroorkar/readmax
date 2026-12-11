//! Preview and import of one watched folder.
//!
//! Import is incremental: a file whose size and modified time match the last
//! scan is not read again. New or changed files are hashed, their metadata and
//! cover read, and PDFs with too few pages are recorded as skipped. Known files
//! that vanished are flagged missing, never dropped.

use super::covers;
use super::meta::{self, BookMeta};
use super::models::Folder;
use super::rules::{Reason, Rules};
use super::series;
use super::source;
use super::walk::{Found, walk};
use crate::books::hash::partial_md5;
use crate::error::{Error, Result};
use crate::store::{FileState, ImportedMeta, Store};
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
    covers_dir: &Path,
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
        if unchanged(k, f) {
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
        match import_file(store, folder, rules, covers_dir, f, now, &mut report) {
            Ok(Some(hash)) => {
                if k.is_some() {
                    report.updated += 1;
                } else {
                    report.added += 1;
                }
                hashes.push((f, hash));
            }
            Ok(None) => report.skipped_pages += 1,
            Err(e) => report.problems.push(format!(
                "{}: {e}",
                relative(root, &f.logical.to_string_lossy())
            )),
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
    s.prune_orphans()?;
    s.set_folder_scanned(folder.id, now)?;
    Ok(report)
}

/// Hashes and records one new or changed file. Returns None when a rule that
/// needs the file read (PDF page count) rejects it.
fn import_file(
    store: &Mutex<Store>,
    folder: &Folder,
    rules: &Rules,
    covers_dir: &Path,
    f: &Found,
    now: i64,
    report: &mut ImportReport,
) -> Result<Option<String>> {
    let path = Path::new(&f.path);
    let hash = partial_md5(path)?;
    let needs_meta = lock(store)?.needs_meta(&hash)?;
    let mut meta = BookMeta::default();
    if needs_meta {
        match meta::read_meta(path, &f.format) {
            Ok(m) => meta = m,
            // The reader may still open it, so import it under its file name.
            Err(e) => report
                .problems
                .push(format!("{}: no metadata: {e}", f.logical.display())),
        }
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
            return Ok(None);
        }
    }
    let thumb = meta.cover.as_deref().map(covers::thumbnail);

    let s = lock(store)?;
    s.ensure_book(&hash, &f.format, now)?;
    s.upsert_file(&f.path, &hash, Some(folder.id), f.size, f.mtime, now)?;
    if needs_meta {
        s.apply_meta(
            &hash,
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
                covers::save(covers_dir, &hash, &jpeg)?;
                s.set_cover_version(&hash, now)?;
            }
            Some(Err(e)) => {
                report
                    .problems
                    .push(format!("{}: bad cover: {e}", f.logical.display()));
                s.set_cover_version(&hash, -1)?;
            }
            // PDF covers come from the page; other formats without one stay 0.
            None if f.format != "pdf" => s.set_cover_version(&hash, -1)?,
            None => {}
        }
    }
    Ok(Some(hash))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::library::meta::testing_zip as write_zip;

    fn pdf(path: &Path, pages: usize) {
        use lopdf::{Document, Object, Stream, dictionary};
        let mut doc = Document::with_version("1.5");
        let pages_id = doc.new_object_id();
        let kids: Vec<Object> = (0..pages)
            .map(|_| {
                let content = doc.add_object(Stream::new(dictionary! {}, b"".to_vec()));
                doc.add_object(dictionary! {
                    "Type" => "Page", "Parent" => pages_id,
                    "MediaBox" => vec![0.into(), 0.into(), 100.into(), 100.into()],
                    "Contents" => content,
                })
                .into()
            })
            .collect();
        doc.objects.insert(
            pages_id,
            Object::Dictionary(dictionary! {
                "Type" => "Pages", "Kids" => kids, "Count" => pages as i64,
            }),
        );
        let catalog = doc.add_object(dictionary! { "Type" => "Catalog", "Pages" => pages_id });
        doc.trailer.set("Root", catalog);
        // Pad past the 50 KB size rule.
        doc.trailer
            .set("Pad", Object::string_literal(vec![b' '; 60 * 1024]));
        doc.save(path).unwrap();
    }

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
        let r = import(&store, &folder, &Rules::default(), &covers, 10, |_, _| {}).unwrap();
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
        assert_eq!(
            store.lock().unwrap().pdfs_without_cover().unwrap(),
            std::slice::from_ref(&pdf.hash)
        );

        let again = import(&store, &folder, &Rules::default(), &covers, 20, |_, _| {}).unwrap();
        assert_eq!(
            (again.added, again.unchanged, again.skipped_pages),
            (0, 3, 1)
        );

        std::fs::remove_file(Path::new(&folder.path).join("Saga/Saga 02.cbz")).unwrap();
        let third = import(&store, &folder, &Rules::default(), &covers, 30, |_, _| {}).unwrap();
        assert_eq!(third.missing, 1);
        let books = store.lock().unwrap().all_books().unwrap();
        assert_eq!(books.len(), 3, "missing books stay listed");
        // Saga 01 is alone now, so its filename guess goes away.
        let saga01 = books.iter().find(|b| b.file_name == "Saga 01.cbz").unwrap();
        assert_eq!(saga01.series, None);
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

        let r = import(&store, &folder, &Rules::default(), &covers, 10, |_, _| {}).unwrap();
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
}
