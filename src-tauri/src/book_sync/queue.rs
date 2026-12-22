//! The books Android's upload job sends with Readmax closed (UploadJob.kt).
//! The job runs without Rust and the page, so everything it needs is in one
//! JSON text. File paths come from the store, as for an upload.

use crate::store::SyncLibrary;
use serde::{Deserialize, Serialize};
use std::path::Path;

/// What the page asks for; null empties the list.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QueueRequest {
    /// The Google account by email; None lets Play services choose.
    pub account: Option<String>,
    /// The Readmax folder's id in Drive.
    pub folder: String,
    pub mobile_data: bool,
    /// In the order to upload them.
    pub hashes: Vec<String>,
}

#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Queue {
    pub account: Option<String>,
    pub folder: String,
    pub mobile_data: bool,
    pub books: Vec<QueuedBook>,
}

#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct QueuedBook {
    pub hash: String,
    pub uri: String,
    pub size: i64,
    pub name: String,
    /// Shared with the open app, so either carries on what the other began.
    pub session_file: String,
}

/// Where a book's resumable upload is kept between runs.
pub fn session_file(cache: &Path, hash: &str) -> String {
    cache.join(format!("{hash}.upload")).display().to_string()
}

/// None when no asked-for book has a file here.
pub fn build(request: QueueRequest, library: SyncLibrary, cache: &Path) -> Option<Queue> {
    let mut here: std::collections::HashMap<_, _> = library
        .books
        .into_iter()
        .map(|b| (b.hash.clone(), b))
        .collect();
    let books: Vec<_> = request
        .hashes
        .iter()
        .filter_map(|hash| here.remove(hash))
        .map(|b| QueuedBook {
            session_file: session_file(cache, &b.hash),
            hash: b.hash,
            uri: b.path,
            size: b.size,
            name: b.name,
        })
        .collect();
    (!books.is_empty()).then_some(Queue {
        account: request.account,
        folder: request.folder,
        mobile_data: request.mobile_data,
        books,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store::Store;

    fn request(hashes: &[&str]) -> QueueRequest {
        QueueRequest {
            account: Some("reader@example.com".into()),
            folder: "folder1".into(),
            mobile_data: false,
            hashes: hashes.iter().map(|h| h.to_string()).collect(),
        }
    }

    fn library() -> SyncLibrary {
        let mut s = Store::in_memory().unwrap();
        s.upsert_book("aa", "content://tree/One.epub", "epub", 300, 5, 2)
            .unwrap();
        s.upsert_book("bb", "content://tree/Two.pdf", "pdf", 200, 5, 3)
            .unwrap();
        s.sync_library().unwrap()
    }

    #[test]
    fn lists_the_asked_books_in_order_with_paths_from_the_store() {
        let queue = build(
            request(&["bb", "gone", "aa"]),
            library(),
            Path::new("cache"),
        )
        .unwrap();
        let hashes: Vec<_> = queue.books.iter().map(|b| b.hash.as_str()).collect();
        assert_eq!(hashes, ["bb", "aa"]);
        assert_eq!(queue.books[0].uri, "content://tree/Two.pdf");
        assert_eq!(queue.books[0].size, 200);
    }

    #[test]
    fn nothing_to_send_gives_no_queue() {
        assert_eq!(build(request(&[]), library(), Path::new("cache")), None);
        assert_eq!(
            build(request(&["gone"]), library(), Path::new("cache")),
            None
        );
    }

    #[test]
    fn the_json_has_the_names_kotlin_reads() {
        let queue = build(request(&["aa"]), library(), Path::new("cache")).unwrap();
        let json = serde_json::to_value(&queue).unwrap();
        assert_eq!(json["account"], "reader@example.com");
        assert_eq!(json["mobileData"], false);
        assert_eq!(json["books"][0]["name"], "One.epub");
        assert!(
            json["books"][0]["sessionFile"]
                .as_str()
                .unwrap()
                .ends_with("aa.upload")
        );
    }
}
