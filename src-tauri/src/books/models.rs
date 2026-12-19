use serde::{Deserialize, Serialize};

/// A book: one content hash, which may live at several paths.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BookEntry {
    /// Partial MD5 of the content. The book's id everywhere.
    pub hash: String,
    /// The best known path: a present file if there is one.
    pub path: String,
    pub file_name: String,
    /// The book's own title, from its file.
    pub title: Option<String>,
    /// The title the user gave it (Rename), shown in place of `title`.
    pub custom_title: Option<String>,
    pub author: Option<String>,
    /// File extension, lower case: epub, pdf or cbz.
    pub format: String,
    pub series: Option<String>,
    pub series_index: Option<f64>,
    /// Where the series came from: epub3, calibre, comicinfo, folder, filename or user.
    pub series_source: Option<String>,
    pub page_count: Option<i64>,
    /// 0 when there is no cached cover; otherwise changes when the cover does.
    pub cover_version: i64,
    pub custom_cover_version: Option<i64>,
    /// Unix time in milliseconds.
    pub added_at: i64,
    /// Unix time in milliseconds; 0 means never opened.
    pub last_opened: i64,
    /// Number of paths where the file is present. 0 means missing, 2+ duplicates.
    pub copies: i64,
    /// Reading progress from the saved position, 0 to 1.
    pub progress: Option<f64>,
    pub shelves: Vec<i64>,
    pub tags: Vec<String>,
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
    /// The device whose page turn this was; None for this device.
    pub device: Option<String>,
}
