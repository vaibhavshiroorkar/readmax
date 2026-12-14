use serde::Serialize;

/// A folder the user chose to watch.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Folder {
    pub id: i64,
    pub path: String,
    pub added_at: i64,
    pub last_scan_at: Option<i64>,
    /// Books with a present file in this folder.
    pub books: i64,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Shelf {
    pub id: i64,
    pub name: String,
    pub created_at: i64,
    /// The place among its siblings, set by hand; None when never placed.
    pub position: Option<i64>,
}

/// One place a book's file lives.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileEntry {
    pub path: String,
    pub folder_id: Option<i64>,
    pub missing: bool,
    /// The provider's name, when the path holds none (see `set_file_name`).
    pub name: Option<String>,
}

/// One library copy, linked to its book by content hash.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct LibraryFile {
    pub hash: String,
    #[serde(flatten)]
    pub file: FileEntry,
}
