use serde::{Deserialize, Serialize};

/// A book the user opened at least once.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BookEntry {
    /// Partial MD5 of the content. The book's id everywhere.
    pub hash: String,
    pub path: String,
    pub file_name: String,
    pub title: Option<String>,
    pub author: Option<String>,
    /// Unix time in milliseconds.
    pub last_opened: i64,
}

/// Where the reader is in a book. Reflowable books use a CFI plus a text snippet,
/// so another screen size can re-anchor. Fixed-layout books (PDF, comics) use a
/// page index.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Locator {
    Cfi {
        cfi: String,
        fraction: f64,
        snippet: Option<String>,
    },
    #[serde(rename_all = "camelCase")]
    Page {
        index: u32,
        total: u32,
        fraction: f64,
    },
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Position {
    pub locator: Locator,
    /// Unix time in milliseconds.
    pub updated_at: i64,
}
