use serde::{Deserialize, Serialize};

/// A folder tree the user granted access to.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PickedFolder {
    /// On Android, a `content://` tree URI.
    pub uri: String,
}

/// How to walk a folder tree. Both exist so M1 can measure which is faster.
#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ListMethod {
    /// androidx `DocumentFile.listFiles()`: simple, one query per child for type checks.
    DocumentFile,
    /// `DocumentsContract` child queries with a projection: one query per folder.
    DocumentsContract,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ListTreeArgs {
    pub uri: String,
    pub method: ListMethod,
}

/// Counts from one full walk, timed on the device (excludes IPC time).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TreeListing {
    pub files: u32,
    pub folders: u32,
    pub elapsed_ms: f64,
}
