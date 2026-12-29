//! What Readmax knows about books and libraries, without Tauri: the database,
//! scanning, metadata and covers. The Windows and Android apps use it, and so
//! will the web version.

pub mod books;
pub mod error;
pub mod fonts;
pub mod library;
pub mod store;

/// The repository's folder, for tests that read its sample files.
#[cfg(test)]
pub(crate) const REPO: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../..");
