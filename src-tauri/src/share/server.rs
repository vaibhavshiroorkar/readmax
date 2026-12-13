//! The HTTPS server. Routes:
//!   POST /pair          body: the 6-digit code -> a token (text)
//!   GET  /opds          shared folders            (token needed)
//!   GET  /opds/<id>     books of a shared folder  (token needed)
//!   GET  /book/<hash>   the book file             (token needed)

use super::cert::Cert;
use super::feed;
use super::pair::{self, Pairing, Refused};
use bytes::Bytes;
use futures_util::TryStreamExt;
use http_body_util::{BodyExt, Full, Limited, StreamBody, combinators::BoxBody};
use hyper::body::{Frame, Incoming};
use hyper::{Method, Request, Response, StatusCode};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::Instant;
use tokio::net::TcpListener;
use tokio_rustls::TlsAcceptor;
use tokio_rustls::rustls::{self, pki_types};

type Body = BoxBody<Bytes, std::io::Error>;

/// What the server may show. Each call reads the current shared set, so
/// unsharing a folder takes effect at once.
pub trait Library: Send + Sync + 'static {
    fn folders(&self) -> Vec<feed::Folder>;
    /// None when `folder` is not shared.
    fn books(&self, folder: i64) -> Option<(String, Vec<feed::Book>)>;
    /// A file of `hash` inside a shared folder.
    fn file(&self, hash: &str) -> Option<PathBuf>;
    fn knows_token(&self, token: &str) -> bool;
    fn add_token(&self, token: &str);
}

pub struct Running {
    pub port: u16,
    pairing: Arc<Mutex<Pairing>>,
    stop: tokio::sync::watch::Sender<bool>,
}

impl Running {
    /// A fresh pairing code; the old one stops working.
    pub fn new_code(&self) -> String {
        let code = pair::new_code();
        *self.pairing.lock().expect("pairing lock") = Pairing::new(code.clone(), Instant::now());
        code
    }

    pub fn code(&self) -> String {
        self.pairing
            .lock()
            .expect("pairing lock")
            .code()
            .to_string()
    }
}

impl Drop for Running {
    fn drop(&mut self) {
        let _ = self.stop.send(true);
    }
}

/// ring, for the reason in net.rs (aws-lc-rs is hard to build here).
#[allow(deprecated)]
fn provider() -> rustls::crypto::CryptoProvider {
    rustls::crypto::ring::default_provider()
}

fn tls(cert: &Cert) -> Result<TlsAcceptor, String> {
    let provider = Arc::new(provider());
    let key = pki_types::PrivateKeyDer::Pkcs8(cert.key_der.clone().into());
    let config = rustls::ServerConfig::builder_with_provider(provider)
        .with_safe_default_protocol_versions()
        .map_err(|e| e.to_string())?
        .with_no_client_auth()
        .with_single_cert(vec![cert.der.clone().into()], key)
        .map_err(|e| format!("bad share certificate: {e}"))?;
    Ok(TlsAcceptor::from(Arc::new(config)))
}

/// Listens on `addr` (port 0 picks a free one) until the result is dropped.
pub async fn start(lib: Arc<dyn Library>, cert: &Cert, addr: &str) -> Result<Running, String> {
    let acceptor = tls(cert)?;
    let listener = TcpListener::bind(addr)
        .await
        .map_err(|e| format!("could not listen on {addr}: {e}"))?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    let pairing = Arc::new(Mutex::new(Pairing::new(pair::new_code(), Instant::now())));
    let (stop, mut stopped) = tokio::sync::watch::channel(false);
    let state = (lib, pairing.clone());
    tokio::spawn(async move {
        loop {
            let (tcp, _) = tokio::select! {
                got = listener.accept() => match got {
                    Ok(c) => c,
                    Err(e) => { eprintln!("share: accept failed: {e}"); continue; }
                },
                _ = stopped.changed() => break,
            };
            let (acceptor, state) = (acceptor.clone(), state.clone());
            tokio::spawn(async move {
                let Ok(stream) = acceptor.accept(tcp).await else {
                    return;
                };
                let service = hyper::service::service_fn(move |req| {
                    let state = state.clone();
                    async move {
                        Ok::<_, std::convert::Infallible>(handle(req, &state.0, &state.1).await)
                    }
                });
                let io = hyper_util::rt::TokioIo::new(stream);
                if let Err(e) = hyper::server::conn::http1::Builder::new()
                    .serve_connection(io, service)
                    .await
                {
                    eprintln!("share: connection ended: {e}");
                }
            });
        }
    });
    Ok(Running {
        port,
        pairing,
        stop,
    })
}

fn text(status: StatusCode, body: impl Into<Bytes>, kind: &str) -> Response<Body> {
    Response::builder()
        .status(status)
        .header("content-type", kind)
        .body(
            Full::new(body.into())
                .map_err(|never| match never {})
                .boxed(),
        )
        .expect("static response parts are valid")
}

fn status(s: StatusCode) -> Response<Body> {
    text(s, s.canonical_reason().unwrap_or(""), "text/plain")
}

fn bearer(req: &Request<Incoming>) -> Option<&str> {
    req.headers()
        .get("authorization")?
        .to_str()
        .ok()?
        .strip_prefix("Bearer ")
}

async fn handle(
    req: Request<Incoming>,
    lib: &Arc<dyn Library>,
    pairing: &Mutex<Pairing>,
) -> Response<Body> {
    let path = req.uri().path().to_string();
    if req.method() == Method::POST && path == "/pair" {
        let Ok(body) = Limited::new(req.into_body(), 64).collect().await else {
            return status(StatusCode::PAYLOAD_TOO_LARGE);
        };
        let guess = String::from_utf8_lossy(&body.to_bytes()).trim().to_string();
        let checked = pairing
            .lock()
            .expect("pairing lock")
            .check(&guess, Instant::now());
        return match checked {
            Ok(()) => {
                let token = pair::new_token();
                lib.add_token(&token);
                text(StatusCode::OK, token, "text/plain")
            }
            Err(Refused::Wrong) => status(StatusCode::FORBIDDEN),
            Err(Refused::Expired) => status(StatusCode::GONE),
            Err(Refused::TooManyTries) => status(StatusCode::TOO_MANY_REQUESTS),
        };
    }
    if req.method() != Method::GET {
        return status(StatusCode::METHOD_NOT_ALLOWED);
    }
    if !bearer(&req).is_some_and(|t| lib.knows_token(t)) {
        return status(StatusCode::UNAUTHORIZED);
    }
    const OPDS: &str = "application/atom+xml;profile=opds-catalog";
    if path == "/opds" {
        return text(StatusCode::OK, feed::root(&lib.folders()), OPDS);
    }
    if let Some(id) = path.strip_prefix("/opds/") {
        return match id.parse().ok().and_then(|id| lib.books(id)) {
            Some((name, books)) => text(StatusCode::OK, feed::folder(&name, &books), OPDS),
            None => status(StatusCode::NOT_FOUND),
        };
    }
    if let Some(hash) = path.strip_prefix("/book/") {
        let Some(file) = lib.file(hash) else {
            return status(StatusCode::NOT_FOUND);
        };
        let opened = match tokio::fs::File::open(&file).await {
            Ok(f) => f,
            Err(e) => {
                eprintln!("share: {}: {e}", file.display());
                return status(StatusCode::NOT_FOUND);
            }
        };
        let len = opened.metadata().await.map(|m| m.len()).ok();
        let name = file
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_default();
        let stream = tokio_util::io::ReaderStream::new(opened).map_ok(Frame::data);
        let mut res = Response::builder().header("content-type", feed::mime(&name));
        if let Some(len) = len {
            res = res.header("content-length", len);
        }
        return res
            .body(BodyExt::boxed(StreamBody::new(stream)))
            .expect("valid headers");
    }
    status(StatusCode::NOT_FOUND)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashSet;

    struct Fake {
        tokens: Mutex<HashSet<String>>,
        book: PathBuf,
    }

    impl Library for Fake {
        fn folders(&self) -> Vec<feed::Folder> {
            vec![feed::Folder {
                id: 1,
                name: "Shared".into(),
            }]
        }
        fn books(&self, folder: i64) -> Option<(String, Vec<feed::Book>)> {
            let book = feed::Book {
                hash: "h1".into(),
                title: "Bench book".into(),
                author: Some("Readmax".into()),
                file_name: "bench.epub".into(),
            };
            (folder == 1).then(|| ("Shared".into(), vec![book]))
        }
        fn file(&self, hash: &str) -> Option<PathBuf> {
            (hash == "h1").then(|| self.book.clone())
        }
        fn knows_token(&self, token: &str) -> bool {
            self.tokens.lock().unwrap().contains(token)
        }
        fn add_token(&self, token: &str) {
            self.tokens.lock().unwrap().insert(token.into());
        }
    }

    /// Accepts exactly one certificate, by SHA-256: what the phone does.
    #[derive(Debug)]
    struct Pinned(String);

    impl rustls::client::danger::ServerCertVerifier for Pinned {
        fn verify_server_cert(
            &self,
            end: &pki_types::CertificateDer<'_>,
            _: &[pki_types::CertificateDer<'_>],
            _: &pki_types::ServerName<'_>,
            _: &[u8],
            _: pki_types::UnixTime,
        ) -> Result<rustls::client::danger::ServerCertVerified, rustls::Error> {
            if super::super::cert::fingerprint(end) == self.0 {
                Ok(rustls::client::danger::ServerCertVerified::assertion())
            } else {
                Err(rustls::Error::General(
                    "certificate does not match the pin".into(),
                ))
            }
        }
        fn verify_tls12_signature(
            &self,
            m: &[u8],
            c: &pki_types::CertificateDer<'_>,
            d: &rustls::DigitallySignedStruct,
        ) -> Result<rustls::client::danger::HandshakeSignatureValid, rustls::Error> {
            let algs = provider().signature_verification_algorithms;
            rustls::crypto::verify_tls12_signature(m, c, d, &algs)
        }
        fn verify_tls13_signature(
            &self,
            m: &[u8],
            c: &pki_types::CertificateDer<'_>,
            d: &rustls::DigitallySignedStruct,
        ) -> Result<rustls::client::danger::HandshakeSignatureValid, rustls::Error> {
            let algs = provider().signature_verification_algorithms;
            rustls::crypto::verify_tls13_signature(m, c, d, &algs)
        }
        fn supported_verify_schemes(&self) -> Vec<rustls::SignatureScheme> {
            provider()
                .signature_verification_algorithms
                .supported_schemes()
        }
    }

    fn client(pin: &str) -> reqwest::Client {
        let tls = rustls::ClientConfig::builder_with_provider(Arc::new(provider()))
            .with_safe_default_protocol_versions()
            .unwrap()
            .dangerous()
            .with_custom_certificate_verifier(Arc::new(Pinned(pin.into())))
            .with_no_client_auth();
        reqwest::Client::builder()
            .tls_backend_preconfigured(tls)
            .build()
            .unwrap()
    }

    async fn serve() -> (Running, String, PathBuf) {
        let book = std::env::temp_dir().join(format!("readmax-share-{}.epub", std::process::id()));
        std::fs::write(&book, b"EPUB BYTES").unwrap();
        let cert = Cert::make().unwrap();
        let lib = Arc::new(Fake {
            tokens: Mutex::new(HashSet::new()),
            book: book.clone(),
        });
        let running = start(lib, &cert, "127.0.0.1:0").await.unwrap();
        (running, cert.fingerprint(), book)
    }

    #[tokio::test]
    async fn pairs_then_serves_feed_and_book() {
        let (s, pin, book) = serve().await;
        let base = format!("https://127.0.0.1:{}", s.port);
        let c = client(&pin);

        let res = c.get(format!("{base}/opds")).send().await.unwrap();
        assert_eq!(res.status(), 401, "no token, no feed");

        let res = c
            .post(format!("{base}/pair"))
            .body("000000x")
            .send()
            .await
            .unwrap();
        assert_eq!(res.status(), 403);
        let token = c
            .post(format!("{base}/pair"))
            .body(s.code())
            .send()
            .await
            .unwrap()
            .text()
            .await
            .unwrap();
        assert!(token.len() >= 43);

        let feed = c
            .get(format!("{base}/opds"))
            .bearer_auth(&token)
            .send()
            .await
            .unwrap()
            .text()
            .await
            .unwrap();
        assert!(feed.contains("/opds/1"));
        let res = c
            .get(format!("{base}/opds/2"))
            .bearer_auth(&token)
            .send()
            .await
            .unwrap();
        assert_eq!(res.status(), 404);
        let res = c
            .get(format!("{base}/book/h1"))
            .bearer_auth(&token)
            .send()
            .await
            .unwrap();
        assert_eq!(res.headers()["content-type"], "application/epub+zip");
        assert_eq!(res.bytes().await.unwrap().as_ref(), b"EPUB BYTES");
        let res = c
            .get(format!("{base}/book/..%2Fh1"))
            .bearer_auth(&token)
            .send()
            .await
            .unwrap();
        assert_eq!(res.status(), 404);
        std::fs::remove_file(book).unwrap();
    }

    #[tokio::test]
    async fn a_client_with_another_pin_cannot_connect() {
        let (s, _, _) = serve().await;
        let wrong = client(&"0".repeat(64));
        assert!(
            wrong
                .get(format!("https://127.0.0.1:{}/opds", s.port))
                .send()
                .await
                .is_err()
        );
    }

    /// Serves the bench EPUB on 0.0.0.0:41751 for ten minutes, for the
    /// emulator check (it reaches this PC at 10.0.2.2). Run by hand:
    /// `cargo test --lib serve_for_emulator -- --ignored --nocapture`
    #[tokio::test]
    #[ignore = "manual: serves for ten minutes"]
    async fn serve_for_emulator() {
        let book = std::fs::canonicalize("../src/bench/fixtures/bench.epub").unwrap();
        let cert = Cert::make().unwrap();
        let lib = Arc::new(Fake {
            tokens: Mutex::new(HashSet::new()),
            book,
        });
        let s = start(lib, &cert, "0.0.0.0:41751").await.unwrap();
        println!(
            "SERVING port {} code {} pin {}",
            s.port,
            s.code(),
            cert.fingerprint()
        );
        tokio::time::sleep(std::time::Duration::from_secs(600)).await;
    }
}
