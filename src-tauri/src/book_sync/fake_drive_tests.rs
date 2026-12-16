//! The Windows transfers against a local fake of Drive's upload and download
//! endpoints, including a cut in the middle of each.

use super::desktop::{self, Endpoints};
use super::protocol::{CHUNK, md5_hex};
use super::{DownloadArgs, UploadArgs};
use bytes::Bytes;
use http_body_util::{BodyExt, Full};
use hyper::body::Incoming;
use hyper::server::conn::http1;
use hyper::service::service_fn;
use hyper::{Request, Response, StatusCode};
use hyper_util::rt::TokioIo;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use tokio::net::TcpListener;

#[derive(Default)]
struct Fake {
    /// Bytes the fake Drive holds for the one upload session.
    stored: Vec<u8>,
    sessions_started: usize,
    /// Keep the first chunk but answer 500, as a dropped connection would.
    cut_first_chunk: bool,
    chunks: usize,
    /// The file downloads serve.
    file: Vec<u8>,
}

fn reply(status: StatusCode, headers: &[(&str, String)], body: Vec<u8>) -> Response<Full<Bytes>> {
    let mut r = Response::builder().status(status);
    for (k, v) in headers {
        r = r.header(*k, v);
    }
    r.body(Full::new(Bytes::from(body))).unwrap()
}

fn done_json(stored: &[u8]) -> Vec<u8> {
    format!(
        r#"{{"id":"file1","md5Checksum":"{}"}}"#,
        md5_hex(stored).unwrap()
    )
    .into_bytes()
}

async fn handle(
    base: String,
    fake: Arc<Mutex<Fake>>,
    req: Request<Incoming>,
) -> Result<Response<Full<Bytes>>, hyper::Error> {
    let path = req.uri().path().to_string();
    let range = req
        .headers()
        .get("content-range")
        .or_else(|| req.headers().get("range"))
        .and_then(|v| v.to_str().ok())
        .map(String::from);
    let method = req.method().clone();
    let body = req.into_body().collect().await?.to_bytes();
    let mut f = fake.lock().unwrap();
    Ok(match (method.as_str(), path.as_str()) {
        ("POST", "/upload") => {
            f.sessions_started += 1;
            f.stored.clear();
            reply(
                StatusCode::OK,
                &[("Location", format!("{base}/session"))],
                vec![],
            )
        }
        ("PUT", "/session") => {
            let range = range.unwrap_or_default();
            let total: usize = range.rsplit('/').next().unwrap().parse().unwrap();
            if !range.starts_with("bytes */") {
                let start: usize = range["bytes ".len()..]
                    .split('-')
                    .next()
                    .unwrap()
                    .parse()
                    .unwrap();
                assert_eq!(start, f.stored.len(), "chunks arrive in order");
                f.stored.extend_from_slice(&body);
                f.chunks += 1;
                if f.cut_first_chunk && f.chunks == 1 {
                    return Ok(reply(StatusCode::INTERNAL_SERVER_ERROR, &[], vec![]));
                }
            }
            if f.stored.len() == total {
                reply(StatusCode::OK, &[], done_json(&f.stored))
            } else if f.stored.is_empty() {
                reply(StatusCode::PERMANENT_REDIRECT, &[], vec![])
            } else {
                let end = f.stored.len() - 1;
                reply(
                    StatusCode::PERMANENT_REDIRECT,
                    &[("Range", format!("bytes=0-{end}"))],
                    vec![],
                )
            }
        }
        ("GET", "/files/file1") => match range {
            Some(r) => {
                let from: usize = r["bytes=".len()..].trim_end_matches('-').parse().unwrap();
                reply(StatusCode::PARTIAL_CONTENT, &[], f.file[from..].to_vec())
            }
            None => reply(StatusCode::OK, &[], f.file.clone()),
        },
        _ => reply(StatusCode::NOT_FOUND, &[], vec![]),
    })
}

async fn serve(fake: Arc<Mutex<Fake>>) -> Endpoints {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let base = format!("http://{}", listener.local_addr().unwrap());
    let b = base.clone();
    tokio::spawn(async move {
        loop {
            let (stream, _) = listener.accept().await.unwrap();
            let (fake, base) = (fake.clone(), b.clone());
            tokio::spawn(async move {
                let svc = service_fn(move |req| handle(base.clone(), fake.clone(), req));
                let _ = http1::Builder::new()
                    .serve_connection(TokioIo::new(stream), svc)
                    .await;
            });
        }
    });
    Endpoints {
        upload: format!("{base}/upload"),
        files: format!("{base}/files"),
    }
}

fn temp_dir(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("readmax-fakedrive-{name}-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();
    dir
}

/// A book a little over one chunk, so the upload takes two.
fn book() -> Vec<u8> {
    (0..CHUNK as usize + 1000)
        .map(|i| (i % 251) as u8)
        .collect()
}

#[tokio::test]
async fn an_upload_cut_after_one_chunk_resumes_where_drive_stopped() {
    let dir = temp_dir("upload");
    let data = book();
    let path = dir.join("Big.pdf");
    std::fs::write(&path, &data).unwrap();
    let fake = Arc::new(Mutex::new(Fake {
        cut_first_chunk: true,
        ..Fake::default()
    }));
    let ep = serve(fake.clone()).await;
    let http = desktop::client().unwrap();
    let session = dir.join("abc.upload");
    let args = UploadArgs {
        token: "t".into(),
        path: path.display().to_string(),
        size: data.len() as u64,
        name: "Big.pdf".into(),
        parent: "folder".into(),
        hash: "abc".into(),
        session_file: session.display().to_string(),
    };

    assert!(desktop::upload(&http, &ep, &args).await.is_err());
    assert!(session.exists(), "the session is kept for the next run");

    let done = desktop::upload(&http, &ep, &args).await.unwrap();
    assert_eq!(done.id, "file1");
    assert_eq!(done.md5, md5_hex(&data[..]).unwrap());
    let f = fake.lock().unwrap();
    assert_eq!(
        f.sessions_started, 1,
        "the second run resumed, not restarted"
    );
    assert_eq!(f.chunks, 2, "only the missing chunk went again");
    assert_eq!(f.stored, data);
    assert!(!session.exists());
    let _ = std::fs::remove_dir_all(&dir);
}

#[tokio::test]
async fn a_download_carries_on_from_a_half_written_file() {
    let dir = temp_dir("download");
    let data = book();
    let fake = Arc::new(Mutex::new(Fake {
        file: data.clone(),
        ..Fake::default()
    }));
    let ep = serve(fake).await;
    let http = desktop::client().unwrap();
    let part = dir.join("file1.part");
    let half = data.len() / 2;
    std::fs::write(&part, &data[..half]).unwrap();
    let args = DownloadArgs {
        token: "t".into(),
        file_id: "file1".into(),
        size: data.len() as u64,
        part: part.display().to_string(),
    };
    desktop::download(&http, &ep, &args).await.unwrap();
    assert_eq!(std::fs::read(&part).unwrap(), data);

    // A fresh download writes the whole file.
    std::fs::remove_file(&part).unwrap();
    desktop::download(&http, &ep, &args).await.unwrap();
    assert_eq!(std::fs::read(&part).unwrap(), data);
    let _ = std::fs::remove_dir_all(&dir);
}
