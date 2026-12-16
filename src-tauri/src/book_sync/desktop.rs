//! Book transfers on Windows: Drive's resumable upload and ranged download,
//! with reqwest. Android does the same in Kotlin (DriveTransfer.kt), since
//! Rust has no HTTP client there.

use super::protocol::{self, CHUNK, FILES_URL, UPLOAD_URL};
use super::{DownloadArgs, UploadArgs, Uploaded};
use crate::error::{Error, Result};
use reqwest::{Client, StatusCode, header};
use serde::{Deserialize, Serialize};
use std::io::{Read, Seek, SeekFrom, Write};
use std::path::Path;
use std::time::Duration;

fn err(context: &str, e: impl std::fmt::Display) -> Error {
    Error::Internal(format!("{context}: {e}"))
}

/// Where Drive answers. Tests point these at a fake.
pub struct Endpoints {
    pub upload: String,
    pub files: String,
}

impl Endpoints {
    pub fn drive() -> Self {
        Self {
            upload: UPLOAD_URL.into(),
            files: FILES_URL.into(),
        }
    }
}

pub fn client() -> Result<Client> {
    crate::net::install_crypto_provider();
    Client::builder()
        .connect_timeout(Duration::from_secs(20))
        // Per read, not per transfer: a large book may take an hour.
        .read_timeout(Duration::from_secs(60))
        .build()
        .map_err(|e| err("HTTP client", e))
}

/// Drive's error text, for the Account page (it maps 401 and a full Drive).
async fn refused(context: &str, r: reqwest::Response) -> Error {
    let status = r.status();
    let body = r.text().await.unwrap_or_default();
    let reason = serde_json::from_str::<serde_json::Value>(&body)
        .ok()
        .and_then(|v| v["error"]["errors"][0]["reason"].as_str().map(String::from))
        .unwrap_or_default();
    Error::Internal(format!(
        "{context}: Google Drive answered HTTP {} {reason}",
        status.as_u16()
    ))
}

/// A started upload, kept on disk so the next run resumes it.
#[derive(Serialize, Deserialize)]
struct Session {
    uri: String,
    size: u64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct DriveFile {
    id: String,
    md5_checksum: Option<String>,
}

pub async fn upload(http: &Client, ep: &Endpoints, args: &UploadArgs) -> Result<Uploaded> {
    let session_path = Path::new(&args.session_file);
    let size = args.size;
    let mut session = read_session(session_path).filter(|s| s.size == size);
    let mut offset = 0;
    if let Some(s) = &session {
        match status(http, &args.token, &s.uri, size).await? {
            Progress::Done(file) => return finish(http, ep, args, session_path, file).await,
            Progress::At(at) => offset = at,
            Progress::Expired => session = None,
        }
    }
    let uri = match session {
        Some(s) => s.uri,
        None => {
            let uri = start(http, ep, args).await?;
            write_session(
                session_path,
                &Session {
                    uri: uri.clone(),
                    size,
                },
            )?;
            offset = 0;
            uri
        }
    };

    let path = args.path.clone();
    let mut file = crate::library::source::open(&path).map_err(|e| err("opening the book", e))?;
    loop {
        let len = CHUNK.min(size - offset);
        file.seek(SeekFrom::Start(offset))?;
        let mut chunk = vec![0u8; len as usize];
        file.read_exact(&mut chunk)?;
        let r = http
            .put(&uri)
            .bearer_auth(&args.token)
            .header(
                header::CONTENT_RANGE,
                protocol::chunk_range(offset, len, size),
            )
            .body(chunk)
            .send()
            .await
            .map_err(|e| err("uploading", e))?;
        match r.status() {
            StatusCode::OK | StatusCode::CREATED => {
                let done: DriveFile = r.json().await.map_err(|e| err("upload reply", e))?;
                return finish(http, ep, args, session_path, done).await;
            }
            StatusCode::PERMANENT_REDIRECT => {
                let range = r.headers().get(header::RANGE).and_then(|v| v.to_str().ok());
                offset = protocol::next_offset(range);
            }
            StatusCode::NOT_FOUND => {
                // The session expired between chunks: start over next run.
                let _ = std::fs::remove_file(session_path);
                return Err(Error::Internal(
                    "Drive ended the upload; it starts again on the next sync".into(),
                ));
            }
            _ => return Err(refused("uploading", r).await),
        }
    }
}

enum Progress {
    Done(DriveFile),
    At(u64),
    Expired,
}

async fn status(http: &Client, token: &str, uri: &str, size: u64) -> Result<Progress> {
    let r = http
        .put(uri)
        .bearer_auth(token)
        .header(header::CONTENT_RANGE, protocol::chunk_range(0, 0, size))
        .header(header::CONTENT_LENGTH, 0)
        .send()
        .await
        .map_err(|e| err("resuming the upload", e))?;
    match r.status() {
        StatusCode::OK | StatusCode::CREATED => Ok(Progress::Done(
            r.json().await.map_err(|e| err("upload reply", e))?,
        )),
        StatusCode::PERMANENT_REDIRECT => Ok(Progress::At(protocol::next_offset(
            r.headers().get(header::RANGE).and_then(|v| v.to_str().ok()),
        ))),
        StatusCode::NOT_FOUND | StatusCode::GONE => Ok(Progress::Expired),
        _ => Err(refused("resuming the upload", r).await),
    }
}

async fn start(http: &Client, ep: &Endpoints, args: &UploadArgs) -> Result<String> {
    let r = http
        .post(&ep.upload)
        .bearer_auth(&args.token)
        .header("X-Upload-Content-Type", "application/octet-stream")
        .header("X-Upload-Content-Length", args.size)
        .json(&protocol::upload_metadata(
            &args.name,
            &args.parent,
            &args.hash,
        ))
        .send()
        .await
        .map_err(|e| err("starting the upload", e))?;
    if !r.status().is_success() {
        return Err(refused("starting the upload", r).await);
    }
    r.headers()
        .get(header::LOCATION)
        .and_then(|v| v.to_str().ok())
        .map(String::from)
        .ok_or_else(|| Error::Internal("Drive sent no upload address".into()))
}

/// Compares Drive's checksum with the file's; a mismatch removes the copy.
async fn finish(
    http: &Client,
    ep: &Endpoints,
    args: &UploadArgs,
    session: &Path,
    file: DriveFile,
) -> Result<Uploaded> {
    let _ = std::fs::remove_file(session);
    let local = {
        let path = args.path.clone();
        crate::books::commands::blocking(move || {
            let f = crate::library::source::open(&path)?;
            Ok(protocol::md5_hex(std::io::BufReader::new(f))?)
        })
        .await?
    };
    let remote = file.md5_checksum.unwrap_or_default();
    if !remote.eq_ignore_ascii_case(&local) {
        let _ = http
            .delete(format!("{}/{}", ep.files, file.id))
            .bearer_auth(&args.token)
            .send()
            .await;
        return Err(Error::Internal(format!(
            "{}: the copy in Drive did not match the file; it uploads again next time",
            args.name
        )));
    }
    Ok(Uploaded {
        id: file.id,
        md5: local,
    })
}

fn read_session(path: &Path) -> Option<Session> {
    let text = std::fs::read_to_string(path).ok()?;
    serde_json::from_str(&text)
        .map_err(|e| {
            log::warn!(
                "BOOKSYNC dropped a damaged upload session {}: {e}",
                path.display()
            )
        })
        .ok()
}

fn write_session(path: &Path, session: &Session) -> Result<()> {
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir)?;
    }
    let text = serde_json::to_string(session).map_err(|e| err("upload session", e))?;
    std::fs::write(path, text)?;
    Ok(())
}

/// Downloads into `args.part`, carrying on from what is already there.
pub async fn download(http: &Client, ep: &Endpoints, args: &DownloadArgs) -> Result<()> {
    let part = Path::new(&args.part);
    if let Some(dir) = part.parent() {
        std::fs::create_dir_all(dir)?;
    }
    let mut have = std::fs::metadata(part).map(|m| m.len()).unwrap_or(0);
    if have > args.size {
        std::fs::remove_file(part)?;
        have = 0;
    }
    if have == args.size {
        return Ok(());
    }
    let mut req = http
        .get(format!("{}/{}?alt=media", ep.files, args.file_id))
        .bearer_auth(&args.token);
    if have > 0 {
        req = req.header(header::RANGE, format!("bytes={have}-"));
    }
    let mut r = req.send().await.map_err(|e| err("downloading", e))?;
    let append = match r.status() {
        StatusCode::PARTIAL_CONTENT => true,
        StatusCode::OK => false,
        _ => return Err(refused("downloading", r).await),
    };
    let mut out = std::fs::OpenOptions::new()
        .create(true)
        .append(append)
        .write(true)
        .truncate(!append)
        .open(part)?;
    while let Some(bytes) = r.chunk().await.map_err(|e| err("downloading", e))? {
        out.write_all(&bytes)?;
    }
    out.flush()?;
    Ok(())
}
