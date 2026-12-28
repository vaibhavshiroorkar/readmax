//! "Search" for text selected in a book, Google's permissions page, and
//! Readmax's own website. Rust holds the links, so the page never opens an
//! address of its choosing.

use crate::error::{Error, Result};

const SEARCH_PREFIX: &str = "https://www.google.com/search?q=";
/// Where the user ends Readmax's access on every device. `WebTab.kt` lets
/// this link through by the same text.
const PERMISSIONS_URL: &str = "https://myaccount.google.com/permissions";
/// Readmax's website. `WebTab.kt` lets these through by the same text.
const SITE_HOME_URL: &str = "https://readmax.shiroorkar.com/";
const SITE_HELP_URL: &str = "https://readmax.shiroorkar.com/help/";
/// Google ignores words past the 32nd (assumed, from Google's search help).
const MAX_WORDS: usize = 32;
/// Keeps the link short when the words are long.
const MAX_CHARS: usize = 400;

/// The Google search link for a selection: whitespace collapsed, cut to
/// 32 words and 400 characters.
pub fn search_url(text: &str) -> Result<String> {
    let words: Vec<&str> = text.split_whitespace().take(MAX_WORDS).collect();
    let line: String = words.join(" ").chars().take(MAX_CHARS).collect();
    if !line.chars().any(char::is_alphanumeric) {
        return Err(Error::Internal("nothing to search for".into()));
    }
    let query: String = url::form_urlencoded::byte_serialize(line.as_bytes()).collect();
    Ok(format!("{SEARCH_PREFIX}{query}"))
}

/// Opens a Google search for text selected in a book. Android raises a Chrome
/// sheet over the book. On Windows this is the browser, for when the sheet of
/// `google_sheet.rs` cannot show.
#[tauri::command]
pub fn search_web(text: String, app: tauri::AppHandle) -> Result<()> {
    open(&app, search_url(&text)?)
}

#[tauri::command]
pub fn open_google_permissions(app: tauri::AppHandle) -> Result<()> {
    open(&app, PERMISSIONS_URL.into())
}

/// A page of Readmax's website that Settings, About links to.
#[derive(Clone, Copy, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum SitePage {
    Home,
    Help,
}

impl SitePage {
    fn url(self) -> &'static str {
        match self {
            SitePage::Home => SITE_HOME_URL,
            SitePage::Help => SITE_HELP_URL,
        }
    }
}

#[tauri::command]
pub fn open_site_page(page: SitePage, app: tauri::AppHandle) -> Result<()> {
    open(&app, page.url().into())
}

#[cfg(desktop)]
fn open(_app: &tauri::AppHandle, url: String) -> Result<()> {
    tauri_plugin_opener::open_url(&url, None::<&str>)
        .map_err(|e| Error::Internal(format!("could not open the browser: {e}")))
}

#[cfg(mobile)]
fn open(app: &tauri::AppHandle, url: String) -> Result<()> {
    use tauri_plugin_library::{LibraryExt, WebArgs};
    app.library()
        .open_web(WebArgs { url })
        .map_err(|e| Error::Internal(e.to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn query(text: &str) -> String {
        let url = search_url(text).unwrap();
        url.strip_prefix(SEARCH_PREFIX).unwrap().to_string()
    }

    #[test]
    fn builds_a_google_search() {
        assert_eq!(
            search_url("ice cream").unwrap(),
            "https://www.google.com/search?q=ice+cream"
        );
    }

    #[test]
    fn puts_a_paragraph_on_one_line() {
        assert_eq!(query("  It is\n\n a truth\t"), "It+is+a+truth");
    }

    #[test]
    fn encodes_symbols_and_letters_outside_ascii() {
        assert_eq!(query("Darcy's & co?"), "Darcy%27s+%26+co%3F");
        assert_eq!(query("café #1"), "caf%C3%A9+%231");
    }

    /// Android checks the link again in Kotlin. A difference would fail only
    /// on a phone.
    #[test]
    fn android_lets_every_fixed_link_through() {
        let kotlin = include_str!("../plugins/library/android/src/main/java/WebTab.kt");
        for url in [PERMISSIONS_URL, SitePage::Home.url(), SitePage::Help.url()] {
            assert!(kotlin.contains(&format!("\"{url}\"")), "{url}");
        }
    }

    #[test]
    fn keeps_32_words() {
        let words: Vec<String> = (1..=40).map(|n| format!("w{n}")).collect();
        assert_eq!(query(&words.join(" ")), words[..32].join("+"));
    }

    #[test]
    fn cuts_long_text_between_characters() {
        let long = "é".repeat(500);
        assert_eq!(query(&long), "%C3%A9".repeat(400));
    }

    #[test]
    fn refuses_a_selection_with_nothing_to_search() {
        assert!(search_url("").is_err());
        assert!(search_url(" \n ").is_err());
        assert!(search_url("...!").is_err());
    }
}
