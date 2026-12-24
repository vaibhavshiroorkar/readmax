//! Child web views of the main window on Windows: the Internet tab's site
//! and the Google sheet. Both load untrusted pages, so they get nothing from
//! Readmax: Tauri refuses commands from remote origins, and only web pages
//! load in them.

use tauri::webview::{NewWindowFeatures, NewWindowResponse};
use tauri::{AppHandle, LogicalPosition, LogicalSize, Manager, Runtime, Url, Webview};

use crate::error::{Error, Result};
use crate::internet::Bounds;

pub fn failed(context: &str, e: impl std::fmt::Display) -> Error {
    Error::Internal(format!("{context}: {e}"))
}

pub fn is_web(url: &Url) -> bool {
    matches!(url.scheme(), "http" | "https") || url.as_str() == "about:blank"
}

/// Opens a link that asks for a new window in the view `label` instead.
pub fn new_window_here<R: Runtime>(
    app: AppHandle<R>,
    label: &'static str,
) -> impl Fn(Url, NewWindowFeatures) -> NewWindowResponse<R> + Send + 'static {
    move |url, _| {
        if is_web(&url) {
            let app = app.clone();
            tauri::async_runtime::spawn(async move {
                if let Some(view) = app.get_webview(label)
                    && let Err(e) = view.navigate(url)
                {
                    log::warn!("VIEW {label}, new window: {e}");
                }
            });
        }
        NewWindowResponse::Deny
    }
}

pub fn position(b: &Bounds) -> LogicalPosition<f64> {
    LogicalPosition::new(b.x, b.y)
}

pub fn size(b: &Bounds) -> LogicalSize<f64> {
    LogicalSize::new(b.width.max(1.0), b.height.max(1.0))
}

pub fn place<R: Runtime>(view: &Webview<R>, bounds: &Bounds) -> Result<()> {
    view.set_position(position(bounds))
        .and_then(|_| view.set_size(size(bounds)))
        .map_err(|e| failed("place web view", e))
}

/// Opens the view's current page in the user's own browser. The address
/// comes from the view, never from Readmax's page.
pub fn in_browser<R: Runtime>(view: &Webview<R>) -> Result<()> {
    let url = view.url().map_err(|e| failed("page address", e))?;
    if !matches!(url.scheme(), "http" | "https") {
        return Err(Error::Internal(format!("not a web page: {url}")));
    }
    tauri_plugin_opener::open_url(url.as_str(), None::<&str>)
        .map_err(|e| failed("could not open the browser", e))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn loads_web_pages_only() {
        let web = |url: &str| is_web(&url.parse().unwrap());
        assert!(web("https://www.google.com/search?q=a"));
        assert!(web("http://example.org/"));
        assert!(web("about:blank"));
        assert!(!web("file:///C:/Windows/win.ini"));
        assert!(!web("javascript:alert(1)"));
        assert!(!web("tauri://localhost/"));
        assert!(!web("ms-settings:privacy"));
    }

    #[test]
    fn a_view_is_never_smaller_than_a_pixel() {
        let none = Bounds {
            x: 0.0,
            y: 0.0,
            width: 0.0,
            height: -4.0,
        };
        assert_eq!(size(&none), LogicalSize::new(1.0, 1.0));
    }
}
