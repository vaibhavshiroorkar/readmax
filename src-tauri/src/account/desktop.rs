//! Desktop sign-in: the system browser, a loopback redirect and PKCE, as
//! Google asks of desktop apps. The refresh token stays in Credential
//! Manager; the page only ever sees an access token that lasts an hour.

use std::io::{BufRead, BufReader, ErrorKind, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, Once};
use std::time::{Duration, Instant};

use super::google::{self, Client, Reply};
use super::loopback::{self, Redirect};
use super::pkce::{self, Pkce};
use super::token_store::TokenStore;
use crate::error::{Error, Result};

/// How long the listener waits for the browser.
const SIGN_IN_TIMEOUT: Duration = Duration::from_secs(5 * 60);
/// Refresh this long before Google's expiry, so a token never dies mid-call.
const EXPIRY_MARGIN: Duration = Duration::from_secs(60);

struct Cached {
    token: String,
    expires: Instant,
}

pub struct Account {
    store: TokenStore,
    http: reqwest::Client,
    cache: Mutex<Option<Cached>>,
    cancel: Arc<AtomicBool>,
}

fn internal(context: &str, e: impl std::fmt::Display) -> Error {
    Error::Internal(format!("{context}: {e}"))
}

fn client() -> Result<&'static Client> {
    google::DESKTOP_CLIENT
        .as_ref()
        .ok_or_else(|| Error::Internal("Google sign-in is not set up in this build yet.".into()))
}

/// reqwest is built without a bundled crypto provider (rustls-no-provider);
/// rustls's ring provider is already in the app, so install it once.
fn install_crypto_provider() {
    static ONCE: Once = Once::new();
    ONCE.call_once(|| {
        if rustls::crypto::CryptoProvider::get_default().is_none() {
            // rustls 0.23.48 deprecates ring for lacking post-quantum key
            // exchange. The only provider with it is aws-lc-rs, a C library
            // that is hard to build here; Tauri's updater makes the same
            // call. Err only means another thread installed one first.
            #[allow(deprecated)]
            let _ = rustls::crypto::ring::default_provider().install_default();
        }
    });
}

impl Account {
    pub fn new() -> Result<Self> {
        install_crypto_provider();
        let store = windows_native_keyring_store::Store::new()
            .map_err(|e| internal("Credential Manager", e))?;
        let http = reqwest::Client::builder()
            .timeout(Duration::from_secs(30))
            .build()
            .map_err(|e| internal("HTTP client", e))?;
        Ok(Self {
            store: TokenStore::new(store),
            http,
            cache: Mutex::new(None),
            cancel: Arc::new(AtomicBool::new(false)),
        })
    }

    pub fn signed_in(&self) -> Result<bool> {
        Ok(self
            .store
            .get()
            .map_err(|e| internal("Credential Manager", e))?
            .is_some())
    }

    pub fn cancel_sign_in(&self) {
        self.cancel.store(true, Ordering::SeqCst);
    }

    pub async fn sign_in(&self) -> Result<()> {
        let client = client()?;
        let pkce = Pkce::new().map_err(|e| internal("random numbers", e))?;
        let state = pkce::random_token().map_err(|e| internal("random numbers", e))?;
        let listener = TcpListener::bind(("127.0.0.1", 0))?;
        let redirect = format!("http://127.0.0.1:{}", listener.local_addr()?.port());

        let url = google::auth_url(client.id, &redirect, &pkce.challenge, &state);
        tauri_plugin_opener::open_url(&url, None::<&str>)
            .map_err(|e| internal("opening the browser", e))?;

        self.cancel.store(false, Ordering::SeqCst);
        let cancel = self.cancel.clone();
        let code = tauri::async_runtime::spawn_blocking(move || {
            wait_for_code(&listener, &state, Instant::now() + SIGN_IN_TIMEOUT, &cancel)
        })
        .await
        .map_err(|e| internal("sign-in listener", e))??;

        let form = [
            ("code", code.as_str()),
            ("client_id", client.id),
            ("client_secret", client.secret),
            ("redirect_uri", redirect.as_str()),
            ("grant_type", "authorization_code"),
            ("code_verifier", pkce.verifier.as_str()),
        ];
        let tokens = match self.post_token(&form).await? {
            Reply::Tokens(t) => t,
            Reply::Revoked => {
                return Err(Error::Internal(
                    "Google refused the sign-in code. Try again.".into(),
                ));
            }
            Reply::Failed(m) => return Err(Error::Internal(m)),
        };
        if !google::has_drive_scope(&tokens.scope) {
            return Err(Error::Internal(
                "Readmax needs its own folder in your Google Drive to sync. Sign in again and leave that box ticked.".into(),
            ));
        }
        let refresh = tokens.refresh_token.ok_or_else(|| {
            Error::Internal(
                "Google sent no refresh token, so the sign-in would not last. Try again.".into(),
            )
        })?;
        self.store
            .set(&refresh)
            .map_err(|e| internal("saving to Credential Manager", e))?;
        self.remember(tokens.access_token, tokens.expires_in);
        log::info!("ACCOUNT signed in on this PC");
        Ok(())
    }

    /// A valid access token, or None when not signed in. A refresh token that
    /// Google no longer accepts is deleted, which signs the PC out.
    pub async fn access_token(&self) -> Result<Option<String>> {
        if let Some(c) = self.cache.lock().expect("token cache lock").as_ref()
            && c.expires > Instant::now() + EXPIRY_MARGIN
        {
            return Ok(Some(c.token.clone()));
        }
        let Some(refresh) = self
            .store
            .get()
            .map_err(|e| internal("Credential Manager", e))?
        else {
            return Ok(None);
        };
        let client = client()?;
        let form = [
            ("refresh_token", refresh.as_str()),
            ("client_id", client.id),
            ("client_secret", client.secret),
            ("grant_type", "refresh_token"),
        ];
        match self.post_token(&form).await? {
            Reply::Tokens(t) => {
                let token = t.access_token.clone();
                self.remember(t.access_token, t.expires_in);
                Ok(Some(token))
            }
            Reply::Revoked => {
                log::warn!(
                    "ACCOUNT Google no longer accepts the refresh token; signing this PC out"
                );
                self.forget()?;
                Ok(None)
            }
            Reply::Failed(m) => Err(Error::Internal(m)),
        }
    }

    /// Signs out here, and asks Google to cancel the token. Returns whether
    /// Google confirmed; the local sign-out happens either way.
    pub async fn sign_out(&self) -> Result<bool> {
        let refresh = self
            .store
            .get()
            .map_err(|e| internal("Credential Manager", e))?;
        self.forget()?;
        let Some(refresh) = refresh else {
            return Ok(true);
        };
        let revoked = match self
            .http
            .post(google::REVOKE_URL)
            .form(&[("token", refresh.as_str())])
            .send()
            .await
        {
            Ok(r) if r.status().is_success() => true,
            Ok(r) => {
                log::warn!(
                    "ACCOUNT Google did not revoke the token: HTTP {}",
                    r.status()
                );
                false
            }
            Err(e) => {
                log::warn!("ACCOUNT could not reach Google to revoke the token: {e}");
                false
            }
        };
        log::info!("ACCOUNT signed out on this PC (revoked at Google: {revoked})");
        Ok(revoked)
    }

    fn forget(&self) -> Result<()> {
        *self.cache.lock().expect("token cache lock") = None;
        self.store
            .delete()
            .map_err(|e| internal("Credential Manager", e))
    }

    fn remember(&self, token: String, expires_in: u64) {
        *self.cache.lock().expect("token cache lock") = Some(Cached {
            token,
            expires: Instant::now() + Duration::from_secs(expires_in),
        });
    }

    async fn post_token(&self, form: &[(&str, &str)]) -> Result<Reply> {
        let response = self
            .http
            .post(google::TOKEN_URL)
            .form(form)
            .send()
            .await
            .map_err(|e| internal("could not reach Google", e))?;
        let status = response.status().as_u16();
        let body = response
            .text()
            .await
            .map_err(|e| internal("reading Google's reply", e))?;
        Ok(google::parse_reply(status, &body))
    }
}

/// Serves the loopback port until the browser brings the code, the user
/// cancels, or time runs out. Other requests (a favicon) get a 404.
fn wait_for_code(
    listener: &TcpListener,
    state: &str,
    deadline: Instant,
    cancel: &AtomicBool,
) -> Result<String> {
    listener.set_nonblocking(true)?;
    loop {
        if cancel.load(Ordering::SeqCst) {
            return Err(Error::Internal("Sign-in cancelled.".into()));
        }
        if Instant::now() > deadline {
            return Err(Error::Internal(
                "Sign-in timed out: the browser did not come back within 5 minutes.".into(),
            ));
        }
        match listener.accept() {
            Ok((stream, _)) => match answer(stream, state)? {
                Redirect::Code(code) => return Ok(code),
                Redirect::Refused(reason) => {
                    return Err(Error::Internal(match reason.as_str() {
                        "access_denied" => "Sign-in cancelled in the browser.".into(),
                        other => format!("Google refused the sign-in: {other}"),
                    }));
                }
                Redirect::Other => {}
            },
            Err(e) if e.kind() == ErrorKind::WouldBlock => {
                std::thread::sleep(Duration::from_millis(100));
            }
            Err(e) => return Err(e.into()),
        }
    }
}

fn answer(mut stream: TcpStream, state: &str) -> Result<Redirect> {
    stream.set_nonblocking(false)?;
    stream.set_read_timeout(Some(Duration::from_secs(5)))?;
    let mut line = String::new();
    BufReader::new(&stream).read_line(&mut line)?;
    let redirect = loopback::parse_request_line(&line, state);
    let reply = match &redirect {
        Redirect::Code(_) => loopback::response(true),
        Redirect::Refused(_) => loopback::response(false),
        Redirect::Other => {
            "HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".into()
        }
    };
    stream.write_all(reply.as_bytes())?;
    Ok(redirect)
}
