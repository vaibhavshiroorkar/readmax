//! Desktop sign-in: the system browser, a loopback redirect and PKCE, as
//! Google asks of desktop apps. The refresh token stays in Credential
//! Manager; the page only ever sees an access token that lasts an hour.

use std::io::{BufRead, BufReader, ErrorKind, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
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

/// A sign-in that is not in use yet: the account a switch is moving to.
struct Held {
    refresh: String,
    access: String,
    expires_in: u64,
}

pub struct Account {
    store: TokenStore,
    http: reqwest::Client,
    cache: Mutex<Option<Cached>>,
    /// A switch keeps the chosen account here until the user goes on; the
    /// account in Credential Manager stays the one in use until then.
    held: Mutex<Option<Held>>,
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

impl Account {
    pub fn new() -> Result<Self> {
        crate::net::install_crypto_provider();
        let store = windows_native_keyring_store::Store::new()
            .map_err(|e| internal("Credential Manager", e))?;
        let http = reqwest::Client::builder()
            .timeout(Duration::from_secs(30))
            .build()
            .map_err(|e| internal("HTTP client", e))?;
        Ok(Self::with_store(TokenStore::new(store), http))
    }

    fn with_store(store: TokenStore, http: reqwest::Client) -> Self {
        Self {
            store,
            http,
            cache: Mutex::new(None),
            held: Mutex::new(None),
            cancel: Arc::new(AtomicBool::new(false)),
        }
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

    /// `books`: also ask for the Readmax folder in My Drive (book sync).
    pub async fn sign_in(&self, books: bool) -> Result<()> {
        let held = self.authorize(books).await?;
        self.store
            .set(&held.refresh)
            .map_err(|e| internal("saving to Credential Manager", e))?;
        self.remember(held.access, held.expires_in);
        log::info!("ACCOUNT signed in on this PC");
        Ok(())
    }

    /// A switch, step one: the browser sign-in, for an account the user
    /// picks, kept apart. Returns its access token; the account in use
    /// stays as it is until `switch_commit`.
    pub async fn switch_begin(&self) -> Result<String> {
        let held = self.authorize(true).await?;
        let access = held.access.clone();
        *self.held.lock().expect("held lock") = Some(held);
        log::info!("ACCOUNT switch: a second account signed in, not in use yet");
        Ok(access)
    }

    /// A switch, step two: the held account becomes the one in use and the
    /// old one's access is cancelled at Google. Returns whether Google
    /// confirmed that.
    pub async fn switch_commit(&self) -> Result<bool> {
        let old = self.take_over()?;
        let revoked = match old {
            Some(old) => self.revoke(&old).await,
            None => true,
        };
        log::info!("ACCOUNT switched account on this PC (old revoked: {revoked})");
        Ok(revoked)
    }

    /// Drops the held account and cancels its access; nothing else changes.
    pub async fn switch_cancel(&self) -> Result<()> {
        if let Some(refresh) = self.drop_held() {
            self.revoke(&refresh).await;
            log::info!("ACCOUNT switch cancelled; the account in use is unchanged");
        }
        Ok(())
    }

    /// Forgets the held account; returns its refresh token, for revoking.
    fn drop_held(&self) -> Option<String> {
        self.held
            .lock()
            .expect("held lock")
            .take()
            .map(|h| h.refresh)
    }

    /// Saves the held account as the one in use; returns the old refresh
    /// token, for revoking.
    fn take_over(&self) -> Result<Option<String>> {
        let held =
            self.held.lock().expect("held lock").take().ok_or_else(|| {
                Error::Internal("No account is waiting to be switched to.".into())
            })?;
        let old = self
            .store
            .get()
            .map_err(|e| internal("Credential Manager", e))?;
        self.store
            .set(&held.refresh)
            .map_err(|e| internal("saving to Credential Manager", e))?;
        self.remember(held.access, held.expires_in);
        Ok(old)
    }

    /// The browser sign-in and the code exchange; stores nothing.
    async fn authorize(&self, books: bool) -> Result<Held> {
        let client = client()?;
        let pkce = Pkce::new().map_err(|e| internal("random numbers", e))?;
        let state = pkce::random_token().map_err(|e| internal("random numbers", e))?;
        let listener = TcpListener::bind(("127.0.0.1", 0))?;
        let redirect = format!("http://127.0.0.1:{}", listener.local_addr()?.port());

        let url = google::auth_url(client.id, &redirect, &pkce.challenge, &state, books);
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
        Ok(Held {
            refresh,
            access: tokens.access_token,
            expires_in: tokens.expires_in,
        })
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
        let revoked = self.revoke(&refresh).await;
        log::info!("ACCOUNT signed out on this PC (revoked at Google: {revoked})");
        Ok(revoked)
    }

    /// Asks Google to cancel a token. False when Google did not confirm.
    async fn revoke(&self, token: &str) -> bool {
        match self
            .http
            .post(google::REVOKE_URL)
            .form(&[("token", token)])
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
        }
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

#[cfg(test)]
mod tests {
    use super::*;

    fn account() -> Account {
        let store = TokenStore::new(keyring_core::mock::Store::new().unwrap());
        Account::with_store(store, reqwest::Client::new())
    }

    fn hold(a: &Account, refresh: &str) {
        *a.held.lock().unwrap() = Some(Held {
            refresh: refresh.into(),
            access: format!("access-{refresh}"),
            expires_in: 3600,
        });
    }

    #[test]
    fn a_held_account_is_not_in_use_until_taken_over() {
        let a = account();
        a.store.set("old").unwrap();
        hold(&a, "new");
        assert_eq!(a.store.get().unwrap().as_deref(), Some("old"));
        assert_eq!(a.take_over().unwrap().as_deref(), Some("old"));
        assert_eq!(a.store.get().unwrap().as_deref(), Some("new"));
        let cached = a.cache.lock().unwrap();
        assert_eq!(cached.as_ref().unwrap().token, "access-new");
    }

    #[test]
    fn taking_over_without_a_held_account_changes_nothing() {
        let a = account();
        a.store.set("old").unwrap();
        assert!(a.take_over().is_err());
        assert_eq!(a.store.get().unwrap().as_deref(), Some("old"));
    }

    #[test]
    fn cancel_drops_the_held_account_and_keeps_the_old() {
        let a = account();
        a.store.set("old").unwrap();
        assert_eq!(a.drop_held(), None);
        hold(&a, "new");
        assert_eq!(a.drop_held().as_deref(), Some("new"));
        assert!(a.take_over().is_err());
        assert_eq!(a.store.get().unwrap().as_deref(), Some("old"));
    }
}
