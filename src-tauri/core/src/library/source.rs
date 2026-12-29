//! Where book files live. On desktop a folder is a path and its files open
//! with `std::fs`. On Android a folder is a Storage Access Framework tree and
//! its files are `content://` document URIs. Only the Kotlin side can list and
//! open those, so the Android build installs that access at startup.
//!
//! Everything else in the library keeps one id per file (a path or a URI) and
//! asks this module to list or open it.

use std::fs::File;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;
use std::time::{SystemTime, UNIX_EPOCH};

#[derive(Debug, Clone, PartialEq)]
pub struct Entry {
    pub name: String,
    pub is_dir: bool,
    pub size: i64,
    /// Modified time, Unix milliseconds. 0 when the provider does not say.
    pub mtime: i64,
    /// What `list` or `open` takes to reach this entry: a path or a URI.
    pub id: String,
}

#[derive(Debug, Default)]
pub struct Listing {
    pub entries: Vec<Entry>,
    /// Entries that were seen but could not be read.
    pub errors: Vec<String>,
}

/// Lists and opens `content://` documents. Installed once, on Android.
pub trait ContentFiles: Send + Sync {
    fn list(&self, dir: &str) -> io::Result<Listing>;
    fn open(&self, file: &str) -> io::Result<File>;
    fn stat(&self, file: &str) -> io::Result<Entry>;
}

static CONTENT: OnceLock<Box<dyn ContentFiles>> = OnceLock::new();

#[cfg_attr(not(target_os = "android"), allow(dead_code))]
pub fn install(files: Box<dyn ContentFiles>) {
    if CONTENT.set(files).is_err() {
        log::error!("content file access was installed twice; keeping the first");
    }
}

pub fn is_content(id: &str) -> bool {
    id.starts_with("content://")
}

fn content() -> io::Result<&'static dyn ContentFiles> {
    CONTENT.get().map(|c| c.as_ref()).ok_or_else(|| {
        io::Error::new(
            io::ErrorKind::Unsupported,
            "content:// files can only be read on Android",
        )
    })
}

/// The entries of one folder. Symlinks are left out on desktop: they can
/// loop or leave the folder.
pub fn list(dir: &str) -> io::Result<Listing> {
    if is_content(dir) {
        return content()?.list(dir);
    }
    let mut out = Listing::default();
    for entry in std::fs::read_dir(dir)? {
        let entry = match entry {
            Ok(e) => e,
            Err(e) => {
                out.errors.push(format!("{dir}: {e}"));
                continue;
            }
        };
        let path = entry.path();
        let meta = match entry.metadata() {
            Ok(m) => m,
            Err(e) => {
                out.errors.push(format!("{}: {e}", path.display()));
                continue;
            }
        };
        if meta.file_type().is_symlink() {
            continue;
        }
        out.entries.push(Entry {
            name: entry.file_name().to_string_lossy().into_owned(),
            is_dir: meta.is_dir(),
            size: if meta.is_dir() { 0 } else { meta.len() as i64 },
            mtime: meta.modified().map(unix_ms).unwrap_or(0),
            id: path.display().to_string(),
        });
    }
    Ok(out)
}

pub fn open(file: &str) -> io::Result<File> {
    if is_content(file) {
        content()?.open(file)
    } else {
        File::open(file)
    }
}

/// Name, size and date of one file. A URI need not contain the file's name
/// (Downloads hands out ids like `msf:42`), so only this gives the real one.
pub fn stat(file: &str) -> io::Result<Entry> {
    if is_content(file) {
        return content()?.stat(file);
    }
    let meta = std::fs::metadata(file)?;
    Ok(Entry {
        name: Path::new(file)
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_default(),
        is_dir: meta.is_dir(),
        size: meta.len() as i64,
        mtime: meta.modified().map(unix_ms).unwrap_or(0),
        id: file.to_owned(),
    })
}

/// `open` for callers that hold a `Path`. A URI kept in a `Path` comes back
/// out unchanged.
pub fn open_path(file: &Path) -> io::Result<File> {
    open(&file.to_string_lossy())
}

/// True when the folder exists and can be listed.
pub fn is_folder(dir: &str) -> bool {
    if is_content(dir) {
        list(dir).is_ok()
    } else {
        Path::new(dir).is_dir()
    }
}

/// The path an id stands for, used by rules, series guesses and messages.
/// For a URI it is the decoded document id, like `primary:Books/Dune.epub`.
pub fn logical(id: &str) -> PathBuf {
    if !is_content(id) {
        return PathBuf::from(id);
    }
    let doc = id
        .rsplit_once("/document/")
        .or_else(|| id.rsplit_once("/tree/"))
        .map_or(id, |(_, doc)| doc);
    PathBuf::from(percent_decode(doc))
}

/// The lower-case extension of a file name: "epub", "pdf", "cbz".
pub fn format_of(name: &str) -> String {
    Path::new(name)
        .extension()
        .map(|e| e.to_string_lossy().to_lowercase())
        .unwrap_or_default()
}

fn percent_decode(s: &str) -> String {
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        let hex = bytes
            .get(i + 1..i + 3)
            .and_then(|h| std::str::from_utf8(h).ok())
            .and_then(|h| u8::from_str_radix(h, 16).ok());
        match (bytes[i], hex) {
            (b'%', Some(b)) => {
                out.push(b);
                i += 3;
            }
            (b, _) => {
                out.push(b);
                i += 1;
            }
        }
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn unix_ms(t: SystemTime) -> i64 {
    t.duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

#[cfg(any(test, feature = "testing"))]
pub mod testing {
    //! A stand-in for the Android provider, backed by a real folder, so the
    //! `content://` paths run in desktop tests. Document ids look like the
    //! real external storage ones: `primary:<path under the base>`.
    //! `alias` adds ids with no name in them, like the Downloads provider's.

    use super::*;
    use std::sync::Mutex;

    static ALIASES: Mutex<Vec<(String, String)>> = Mutex::new(Vec::new());

    /// A single-document URI for `doc_id` that reaches `rel` under the base.
    pub fn alias(doc_id: &str, rel: &str) -> String {
        ALIASES
            .lock()
            .unwrap()
            .push((doc_id.to_owned(), rel.to_owned()));
        format!("content://test.documents/document/{}", encode(doc_id))
    }

    const TREE: &str = "content://test.documents/tree/";

    pub struct FakeProvider {
        pub base: PathBuf,
    }

    fn encode(s: &str) -> String {
        s.bytes()
            .map(|b| match b {
                b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                    (b as char).to_string()
                }
                _ => format!("%{b:02X}"),
            })
            .collect()
    }

    /// The tree URI a folder picker would return for `rel` under the base.
    pub fn tree_uri(rel: &str) -> String {
        format!("{TREE}{}", encode(&format!("primary:{rel}")))
    }

    impl FakeProvider {
        fn real(&self, id: &str) -> PathBuf {
            let doc = logical(id).to_string_lossy().into_owned();
            let aliases = ALIASES.lock().unwrap();
            if let Some((_, rel)) = aliases.iter().find(|(d, _)| *d == doc) {
                return self.base.join(rel);
            }
            self.base.join(doc.trim_start_matches("primary:"))
        }

        fn tree(id: &str) -> &str {
            id.split_once("/document/").map_or(id, |(tree, _)| tree)
        }
    }

    impl ContentFiles for FakeProvider {
        fn list(&self, dir: &str) -> io::Result<Listing> {
            let doc = logical(dir).to_string_lossy().into_owned();
            let mut out = list(&self.real(dir).display().to_string())?;
            for e in &mut out.entries {
                let child = format!("{doc}/{}", e.name);
                e.id = format!("{}/document/{}", Self::tree(dir), encode(&child));
            }
            Ok(out)
        }

        fn open(&self, file: &str) -> io::Result<File> {
            File::open(self.real(file))
        }

        fn stat(&self, file: &str) -> io::Result<Entry> {
            let entry = stat(&self.real(file).display().to_string())?;
            Ok(Entry {
                id: file.to_owned(),
                ..entry
            })
        }
    }

    /// Installs a provider over one shared temp folder; tests use distinct
    /// subfolders of it. Returns that folder.
    pub fn provider() -> &'static Path {
        static BASE: OnceLock<tempfile::TempDir> = OnceLock::new();
        BASE.get_or_init(|| {
            let dir = tempfile::tempdir().expect("temp dir");
            install(Box::new(FakeProvider {
                base: dir.path().to_path_buf(),
            }));
            dir
        })
        .path()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn logical_paths_decode_the_document_id() {
        let tree = "content://com.android.externalstorage.documents/tree/primary%3ABooks";
        assert_eq!(logical(tree), PathBuf::from("primary:Books"));
        let file = format!("{tree}/document/primary%3ABooks%2FSci%20Fi%2FDune.epub");
        assert_eq!(
            logical(&file),
            PathBuf::from("primary:Books/Sci Fi/Dune.epub")
        );
        assert_eq!(
            logical("C:\\Books\\a.epub"),
            PathBuf::from("C:\\Books\\a.epub")
        );
    }

    /// The same cases run against `readable()` in src/library/grouping.ts.
    #[test]
    fn logical_paths_match_the_shared_cases() {
        let cases = Path::new(crate::REPO).join("src/library/androidPaths.cases.json");
        let cases: Vec<serde_json::Value> =
            serde_json::from_str(&std::fs::read_to_string(cases).unwrap()).unwrap();
        assert!(!cases.is_empty());
        for case in cases {
            let uri = case["uri"].as_str().unwrap();
            let want = case["logical"].as_str().unwrap();
            assert_eq!(logical(uri), PathBuf::from(want), "{uri}");
        }
    }

    #[test]
    fn formats_come_from_the_extension() {
        assert_eq!(format_of("A.CBZ"), "cbz");
        assert_eq!(format_of("noext"), "");
    }

    #[test]
    fn percent_decoding_keeps_utf8_and_bad_escapes() {
        assert_eq!(percent_decode("Caf%C3%A9%20100%"), "Café 100%");
        assert_eq!(percent_decode("%zz"), "%zz");
    }

    #[test]
    fn content_files_go_through_the_provider() {
        let base = testing::provider().join("source-test");
        std::fs::create_dir_all(base.join("Sub")).unwrap();
        std::fs::write(base.join("Sub").join("a b.epub"), b"hello").unwrap();

        let tree = testing::tree_uri("source-test");
        let top = list(&tree).unwrap();
        assert_eq!(top.entries.len(), 1);
        assert!(top.entries[0].is_dir);
        let sub = list(&top.entries[0].id).unwrap();
        let file = &sub.entries[0];
        assert_eq!(file.name, "a b.epub");
        assert_eq!(
            logical(&file.id),
            PathBuf::from("primary:source-test/Sub/a b.epub")
        );
        let mut text = String::new();
        io::Read::read_to_string(&mut open(&file.id).unwrap(), &mut text).unwrap();
        assert_eq!(text, "hello");
    }
}
