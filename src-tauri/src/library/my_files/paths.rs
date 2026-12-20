//! Which ids My files may touch. The page sends back ids that a listing gave
//! it, and Rust checks each one sits inside a library folder before any
//! change: a page bug must never rename or delete outside the library.

use crate::library::source::{self, is_content};
use std::collections::HashMap;
use std::io;
use std::path::{Component, Path, PathBuf};

/// True when `id` is the folder `root` or anything under it.
pub fn contains(root: &str, id: &str) -> bool {
    if is_content(root) != is_content(id) {
        return false;
    }
    if is_content(id) {
        // A document of this tree. The tree part is compared decoded: the
        // picker and the provider may spell the same tree id differently.
        let tree = id.split_once("/document/").map_or(id, |(tree, _)| tree);
        let same_tree =
            authority(tree) == authority(root) && source::logical(tree) == source::logical(root);
        return same_tree && plain(&source::logical(id)) && rel(root, id).is_some();
    }
    let path = Path::new(id);
    plain(path) && path.starts_with(root)
}

fn authority(uri: &str) -> &str {
    let rest = uri.strip_prefix("content://").unwrap_or(uri);
    rest.split('/').next().unwrap_or(rest)
}

/// True when `id` sits directly in the folder `dir`.
pub fn is_child(dir: &str, id: &str) -> bool {
    source::logical(id).parent() == Some(source::logical(dir).as_path())
}

/// No `.` or `..` steps, so a prefix check means what it says.
fn plain(path: &Path) -> bool {
    path.components()
        .all(|c| !matches!(c, Component::ParentDir | Component::CurDir))
}

/// Where `id` sits under `top`: "Sub/a.epub". None when it is not under it.
pub fn rel(top: &str, id: &str) -> Option<PathBuf> {
    source::logical(id)
        .strip_prefix(source::logical(top))
        .ok()
        .map(Path::to_path_buf)
}

/// Every file under `dir`, by its place relative to `dir`, with its id.
pub fn files_under(dir: &str) -> io::Result<HashMap<PathBuf, String>> {
    let mut out = HashMap::new();
    let mut todo = vec![(dir.to_string(), PathBuf::new())];
    while let Some((at, prefix)) = todo.pop() {
        for entry in source::list(&at)?.entries {
            let place = prefix.join(&entry.name);
            if entry.is_dir {
                todo.push((entry.id, place));
            } else {
                out.insert(place, entry.id);
            }
        }
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::library::source::testing;

    #[test]
    fn desktop_ids_must_sit_inside_the_folder() {
        let root = if cfg!(windows) { "C:\\Books" } else { "/books" };
        let sep = std::path::MAIN_SEPARATOR;
        assert!(contains(root, root));
        assert!(contains(root, &format!("{root}{sep}Sub{sep}a.epub")));
        assert!(!contains(root, &format!("{root}{sep}..{sep}secret.txt")));
        assert!(!contains(root, &format!("{root}2{sep}a.epub")));
        assert!(!contains(root, "content://x/tree/primary%3ABooks"));
    }

    #[test]
    fn android_ids_must_belong_to_the_tree() {
        let tree = "content://com.android.externalstorage.documents/tree/primary%3ABooks";
        let doc = format!("{tree}/document/primary%3ABooks%2FSub%2Fa.epub");
        assert!(contains(tree, tree));
        assert!(contains(tree, &doc));
        // The same tree, spelled with a lower-case escape.
        let spelled = doc.replace("tree/primary%3ABooks", "tree/primary%3aBooks");
        assert!(contains(tree, &spelled));
        let elsewhere = doc.replace("externalstorage", "other");
        assert!(!contains(tree, &elsewhere));
        // Another tree's document, and a document outside this tree's folder.
        let other = "content://com.android.externalstorage.documents/tree/primary%3AOther";
        assert!(!contains(
            tree,
            &format!("{other}/document/primary%3AOther%2Fa.epub")
        ));
        assert!(!contains(
            tree,
            &format!("{tree}/document/primary%3AOther%2Fa.epub")
        ));
        assert!(!contains(
            tree,
            &format!("{tree}/document/primary%3ABooks%2F..%2Fsecret.txt")
        ));
        assert!(!contains(tree, "C:\\Books"));
    }

    #[test]
    fn children_and_relative_places() {
        let tree = "content://a/tree/primary%3ABooks";
        let sub = format!("{tree}/document/primary%3ABooks%2FSub");
        let file = format!("{tree}/document/primary%3ABooks%2FSub%2Fa.epub");
        assert!(is_child(&sub, &file));
        assert!(!is_child(tree, &file));
        assert_eq!(rel(tree, &file), Some(PathBuf::from("Sub").join("a.epub")));
        assert_eq!(rel(&file, tree), None);
    }

    #[test]
    fn files_under_walks_subfolders_through_the_provider() {
        let base = testing::provider().join("paths-test");
        std::fs::create_dir_all(base.join("Sub")).unwrap();
        std::fs::write(base.join("a.epub"), b"a").unwrap();
        std::fs::write(base.join("Sub").join("b.epub"), b"b").unwrap();
        let tree = testing::tree_uri("paths-test");
        let found = files_under(&tree).unwrap();
        assert_eq!(found.len(), 2);
        let b = &found[&PathBuf::from("Sub").join("b.epub")];
        assert_eq!(
            source::logical(b),
            PathBuf::from("primary:paths-test/Sub/b.epub")
        );
    }
}
