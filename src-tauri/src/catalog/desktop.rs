//! Windows: feeds and book downloads with reqwest.

use std::io::Write;
use std::path::{Path, PathBuf};
use std::time::Duration;

use super::Fetched;
use crate::error::{Error, Result};

/// Feeds are text; anything bigger is not a feed.
const MAX_FEED_BYTES: usize = 8 * 1024 * 1024;

pub struct Http(reqwest::Client);

fn failed(context: &str, e: impl std::fmt::Display) -> Error {
    Error::Internal(format!("{context}: {e}"))
}

impl Http {
    pub fn new() -> Result<Self> {
        crate::net::install_crypto_provider();
        let client = reqwest::Client::builder()
            .connect_timeout(Duration::from_secs(20))
            // Per read, not in total: a large book may take minutes.
            .read_timeout(Duration::from_secs(60))
            .user_agent(concat!("Readmax/", env!("CARGO_PKG_VERSION")))
            .build()
            .map_err(|e| failed("HTTP client", e))?;
        Ok(Self(client))
    }

    async fn get(&self, url: &str, accept: &str) -> Result<reqwest::Response> {
        let response = self
            .0
            .get(url)
            .header(reqwest::header::ACCEPT, accept)
            .send()
            .await
            .map_err(|e| failed(url, e))?;
        let status = response.status();
        if !status.is_success() {
            return Err(Error::Internal(format!("{url}: HTTP {}", status.as_u16())));
        }
        Ok(response)
    }

    pub async fn fetch_text(&self, url: &str) -> Result<Fetched> {
        let mut response = self
            .get(
                url,
                "application/atom+xml, application/opds+json, application/xml;q=0.9, */*;q=0.5",
            )
            .await?;
        let final_url = response.url().to_string();
        let content_type = content_type(&response);
        let mut body = Vec::new();
        while let Some(chunk) = response.chunk().await.map_err(|e| failed(url, e))? {
            body.extend_from_slice(&chunk);
            if body.len() > MAX_FEED_BYTES {
                return Err(Error::Internal(format!(
                    "{url}: over 8 MB, not a catalog feed"
                )));
            }
        }
        Ok(Fetched {
            url: final_url,
            content_type,
            body: String::from_utf8_lossy(&body).into_owned(),
        })
    }

    /// Streams a book into `dir`, then gives it a free name there.
    pub async fn download(
        &self,
        url: &str,
        mime: &str,
        title: &str,
        author: Option<&str>,
        dir: &Path,
        on_percent: impl Fn(u8),
    ) -> Result<PathBuf> {
        let mut response = self.get(url, "*/*").await?;
        let served = content_type(&response);
        let ext = super::name::extension(mime, url)
            .or_else(|| super::name::extension(&served, response.url().as_str()))
            .ok_or_else(|| {
                Error::Internal(format!("{url} is not a book Readmax opens ({served})"))
            })?;
        let name = super::name::file_name(title, author, ext);
        let partial = dir.join(format!("{name}.part"));
        let total = response.content_length();
        let mut done = 0u64;
        let mut last = None;
        let result = async {
            let mut file = std::fs::File::create(&partial)?;
            while let Some(chunk) = response.chunk().await.map_err(|e| failed(url, e))? {
                file.write_all(&chunk)?;
                done += chunk.len() as u64;
                if let Some(total) = total.filter(|t| *t > 0) {
                    let percent = (done * 100 / total).min(100) as u8;
                    if last != Some(percent) {
                        last = Some(percent);
                        on_percent(percent);
                    }
                }
            }
            file.sync_all()?;
            if let Some(total) = total
                && done != total
            {
                return Err(Error::Internal(format!(
                    "{url}: the download stopped at {done} of {total} bytes"
                )));
            }
            let target = free_path(dir, &name);
            std::fs::rename(&partial, &target)?;
            Ok(target)
        }
        .await;
        if result.is_err() {
            // Not a book: never leave half of one in the library folder.
            let _ = std::fs::remove_file(&partial);
        }
        result
    }
}

fn content_type(response: &reqwest::Response) -> String {
    response
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_string()
}

/// `name` in `dir`, or "stem (2).ext" and so on when that is taken.
pub fn free_path(dir: &Path, name: &str) -> PathBuf {
    let first = dir.join(name);
    if !first.exists() {
        return first;
    }
    let (stem, ext) = name.rsplit_once('.').unwrap_or((name, ""));
    (2..)
        .map(|n| dir.join(format!("{stem} ({n}).{ext}")))
        .find(|p| !p.exists())
        .expect("some number is free")
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The real servers: run with `cargo test catalog -- --ignored`.
    #[test]
    #[ignore]
    fn fetches_gutenberg_and_downloads_a_book() {
        tauri::async_runtime::block_on(gutenberg());
    }

    async fn gutenberg() {
        let http = Http::new().unwrap();
        let feed = http
            .fetch_text("https://www.gutenberg.org/ebooks.opds/")
            .await
            .unwrap();
        assert!(
            feed.content_type.starts_with("application/atom+xml"),
            "{}",
            feed.content_type
        );
        assert!(feed.body.contains("<feed"));
        let dir = tempfile::tempdir().unwrap();
        let path = http
            .download(
                "https://www.gutenberg.org/ebooks/11.epub.noimages",
                "application/epub+zip",
                "Alice's Adventures in Wonderland",
                Some("Carroll, Lewis"),
                dir.path(),
                |_| {},
            )
            .await
            .unwrap();
        assert_eq!(
            path.file_name().unwrap(),
            "Carroll, Lewis - Alice's Adventures in Wonderland.epub"
        );
        let bytes = std::fs::read(&path).unwrap();
        assert!(bytes.starts_with(b"PK"), "an EPUB is a zip");
        assert_eq!(
            std::fs::read_dir(dir.path()).unwrap().count(),
            1,
            "no .part left"
        );
    }

    #[test]
    fn picks_a_free_name() {
        let dir = tempfile::tempdir().unwrap();
        assert_eq!(
            free_path(dir.path(), "A - B.epub"),
            dir.path().join("A - B.epub")
        );
        std::fs::write(dir.path().join("A - B.epub"), b"x").unwrap();
        assert_eq!(
            free_path(dir.path(), "A - B.epub"),
            dir.path().join("A - B (2).epub")
        );
        std::fs::write(dir.path().join("A - B (2).epub"), b"x").unwrap();
        assert_eq!(
            free_path(dir.path(), "A - B.epub"),
            dir.path().join("A - B (3).epub")
        );
    }
}
