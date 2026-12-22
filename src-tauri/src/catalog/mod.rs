//! Online catalogs (OPDS): fetching feeds and downloading books into a
//! library folder. HTTP runs natively, not in the page: book files often
//! have no CORS headers (DECISIONS.md, "online catalogs: native HTTP").
//! Windows uses reqwest; Android hands the same two jobs to Kotlin.

pub mod commands;
#[cfg(desktop)]
mod desktop;
pub(crate) mod name;

use serde::{Deserialize, Serialize};

#[cfg(desktop)]
pub use desktop::{Http, free_path};

/// A feed as text, for the page's OPDS parser.
#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Fetched {
    /// After redirects: relative links in the feed resolve against it.
    pub url: String,
    pub content_type: String,
    pub body: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadArgs {
    pub url: String,
    /// The type the feed gives the link, e.g. application/epub+zip.
    pub mime: String,
    pub title: String,
    pub author: Option<String>,
    pub folder_id: i64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Saved {
    /// The file's name in the folder.
    pub name: String,
    /// The book, when the library already had this very file: the download
    /// was not kept.
    pub already: Option<crate::books::models::BookEntry>,
}

/// Windows download progress for the page, as `{ url, percent }`.
#[cfg(desktop)]
#[derive(Clone, Serialize)]
pub struct Progress {
    pub url: String,
    pub percent: u8,
}
