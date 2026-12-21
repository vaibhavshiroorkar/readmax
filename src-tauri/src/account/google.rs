//! Google's OAuth endpoints for the desktop client: the sign-in URL and the
//! replies of the token endpoint. Pure functions; desktop.rs does the I/O.

use serde::Deserialize;

/// Readmax's own hidden folder in the user's Drive. A non-sensitive scope:
/// no Google app review (DECISIONS.md, "sync research (M5)").
pub const SCOPE: &str = "https://www.googleapis.com/auth/drive.appdata";
/// Book sync: only the files Readmax makes, in a Readmax folder in My Drive.
/// Also non-sensitive (book sync design, "Where the book files live").
pub const BOOKS_SCOPE: &str = "https://www.googleapis.com/auth/drive.file";
pub const AUTH_URL: &str = "https://accounts.google.com/o/oauth2/v2/auth";
pub const TOKEN_URL: &str = "https://oauth2.googleapis.com/token";
pub const REVOKE_URL: &str = "https://oauth2.googleapis.com/revoke";

/// The "Desktop app" OAuth client from the Readmax Cloud project. Google
/// treats a desktop client's secret as public, since every copy of the app
/// carries it; PKCE is what protects the sign-in.
pub struct Client {
    pub id: &'static str,
    pub secret: &'static str,
}

/// Baked in at build time from outside git (build.rs). None in a build
/// without it: sign-in then says so instead of failing at Google.
pub const DESKTOP_CLIENT: Option<Client> = match (
    option_env!("READMAX_GOOGLE_CLIENT_ID"),
    option_env!("READMAX_GOOGLE_CLIENT_SECRET"),
) {
    (Some(id), Some(secret)) => Some(Client { id, secret }),
    _ => None,
};

/// The scopes to ask for: book sync adds `drive.file` to the app folder.
pub fn scopes(books: bool) -> String {
    if books {
        format!("{SCOPE} {BOOKS_SCOPE}")
    } else {
        SCOPE.to_string()
    }
}

pub fn auth_url(
    client_id: &str,
    redirect_uri: &str,
    challenge: &str,
    state: &str,
    books: bool,
) -> String {
    let mut url = tauri::Url::parse(AUTH_URL).expect("AUTH_URL is a valid URL");
    url.query_pairs_mut()
        .append_pair("client_id", client_id)
        .append_pair("redirect_uri", redirect_uri)
        .append_pair("response_type", "code")
        .append_pair("scope", &scopes(books))
        // Keeps what the user already granted when book sync asks for more.
        .append_pair("include_granted_scopes", "true")
        .append_pair("code_challenge", challenge)
        .append_pair("code_challenge_method", "S256")
        .append_pair("state", state)
        // A refresh token, so the PC stays signed in across restarts.
        .append_pair("access_type", "offline")
        // Google sends a refresh token only with consent; ask every time.
        // The account list too: a switch must not reuse the browser's
        // signed-in account.
        .append_pair("prompt", "select_account consent");
    url.into()
}

#[derive(Debug, Deserialize)]
pub struct TokenReply {
    pub access_token: String,
    pub expires_in: u64,
    pub refresh_token: Option<String>,
    #[serde(default)]
    pub scope: String,
}

#[derive(Debug, Deserialize)]
pub struct ErrorReply {
    pub error: String,
    pub error_description: Option<String>,
}

/// The token endpoint's answer, success or a named error.
#[derive(Debug)]
pub enum Reply {
    Tokens(TokenReply),
    /// `invalid_grant` on refresh: the user removed Readmax's access, or the
    /// token expired. The only cure is signing in again.
    Revoked,
    Failed(String),
}

pub fn parse_reply(status: u16, body: &str) -> Reply {
    if (200..300).contains(&status) {
        return match serde_json::from_str::<TokenReply>(body) {
            Ok(tokens) => Reply::Tokens(tokens),
            Err(e) => Reply::Failed(format!("Google's token reply could not be read: {e}")),
        };
    }
    match serde_json::from_str::<ErrorReply>(body) {
        Ok(e) if e.error == "invalid_grant" => Reply::Revoked,
        Ok(e) => Reply::Failed(match e.error_description {
            Some(d) => format!("Google refused: {} ({d})", e.error),
            None => format!("Google refused: {}", e.error),
        }),
        Err(_) => Reply::Failed(format!("Google answered HTTP {status}")),
    }
}

/// Google lets people untick scopes on the consent screen. Without this one
/// sync cannot work, so the sign-in is refused with a reason.
pub fn has_drive_scope(granted: &str) -> bool {
    granted.split_whitespace().any(|s| s == SCOPE)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sign_in_url_asks_for_the_app_folder_with_pkce() {
        let url = tauri::Url::parse(&auth_url(
            "id-1",
            "http://127.0.0.1:5000",
            "chal",
            "st",
            false,
        ))
        .unwrap();
        let q: std::collections::HashMap<_, _> = url.query_pairs().into_owned().collect();
        assert_eq!(q["scope"], SCOPE);
        assert_eq!(q["code_challenge"], "chal");
        assert_eq!(q["code_challenge_method"], "S256");
        assert_eq!(q["redirect_uri"], "http://127.0.0.1:5000");
        assert_eq!(q["state"], "st");
        assert_eq!(q["access_type"], "offline");
        // The account list every time, so a switch can pick another one.
        assert_eq!(q["prompt"], "select_account consent");
    }

    #[test]
    fn book_sync_adds_the_readmax_folder_and_keeps_the_rest() {
        let url = tauri::Url::parse(&auth_url("id", "http://127.0.0.1:1", "c", "s", true)).unwrap();
        let q: std::collections::HashMap<_, _> = url.query_pairs().into_owned().collect();
        assert_eq!(q["scope"], format!("{SCOPE} {BOOKS_SCOPE}"));
        assert_eq!(q["include_granted_scopes"], "true");
        // The app folder alone still counts as the scope sync needs.
        assert!(has_drive_scope(&q["scope"]));
    }

    #[test]
    fn reads_tokens() {
        let body = r#"{"access_token":"a","expires_in":3599,"refresh_token":"r","scope":"https://www.googleapis.com/auth/drive.appdata","token_type":"Bearer"}"#;
        let Reply::Tokens(t) = parse_reply(200, body) else {
            panic!("expected tokens")
        };
        assert_eq!(t.refresh_token.as_deref(), Some("r"));
        assert!(has_drive_scope(&t.scope));
    }

    #[test]
    fn a_revoked_refresh_token_is_its_own_case() {
        let body =
            r#"{"error":"invalid_grant","error_description":"Token has been expired or revoked."}"#;
        assert!(matches!(parse_reply(400, body), Reply::Revoked));
    }

    #[test]
    fn other_errors_keep_google_words() {
        let body =
            r#"{"error":"invalid_client","error_description":"The OAuth client was not found."}"#;
        let Reply::Failed(m) = parse_reply(401, body) else {
            panic!("expected failure")
        };
        assert!(m.contains("invalid_client") && m.contains("not found"));
        assert!(matches!(parse_reply(502, "<html>"), Reply::Failed(_)));
    }

    #[test]
    fn notices_an_unticked_scope() {
        assert!(!has_drive_scope("openid email"));
        assert!(has_drive_scope(&format!("email {SCOPE}")));
    }
}
