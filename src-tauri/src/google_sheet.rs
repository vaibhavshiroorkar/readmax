//! Windows: Google results in a sheet over the open book. Readmax's page
//! draws the sheet (src/reader/google); Google shows in a child web view in
//! the space the sheet leaves. The page sends the selected text, and
//! `web_search` builds the link.

use tauri::webview::{DownloadEvent, WebviewBuilder};
use tauri::{AppHandle, Manager, Webview, WebviewUrl};

use crate::child_view::{self, failed};
use crate::error::{Error, Result};
use crate::internet::Bounds;
use crate::web_search::search_url;

const LABEL: &str = "google";

fn existing(app: &AppHandle) -> Result<Webview> {
    app.get_webview(LABEL)
        .ok_or_else(|| Error::Internal("Google is not open".into()))
}

/// Async, like the Internet tab's: making a web view inside a synchronous
/// command deadlocks on Windows.
#[tauri::command]
pub async fn google_open(text: String, bounds: Bounds, app: AppHandle) -> Result<()> {
    let url = search_url(&text)?
        .parse()
        .map_err(|e| failed("search link", e))?;
    // One left from an earlier sheet, if its close failed.
    if let Some(view) = app.get_webview(LABEL) {
        view.navigate(url).map_err(|e| failed("open Google", e))?;
        child_view::place(&view, &bounds)?;
        return view.show().map_err(|e| failed("show Google", e));
    }
    let window = app
        .get_window("main")
        .ok_or_else(|| Error::Internal("no main window".into()))?;
    let builder = WebviewBuilder::new(LABEL, WebviewUrl::External(url))
        .on_navigation(child_view::is_web)
        .on_new_window(child_view::new_window_here(app.clone(), LABEL))
        .on_download(|_, event| {
            if let DownloadEvent::Requested { url, .. } = event {
                log::info!("GOOGLE refused a download from {url}");
            }
            false
        });
    let view = window
        .add_child(
            builder,
            child_view::position(&bounds),
            child_view::size(&bounds),
        )
        .map_err(|e| failed("open Google", e))?;
    #[cfg(windows)]
    escape::listen(&view)?;
    Ok(())
}

/// The sheet or the window changed size.
#[tauri::command]
pub async fn google_bounds(bounds: Bounds, app: AppHandle) -> Result<()> {
    match app.get_webview(LABEL) {
        Some(view) => child_view::place(&view, &bounds),
        // The sheet closed while this was on its way.
        None => Ok(()),
    }
}

/// Hidden while the user drags the sheet, since the view cannot follow it.
#[tauri::command]
pub async fn google_visible(visible: bool, app: AppHandle) -> Result<()> {
    let Some(view) = app.get_webview(LABEL) else {
        return Ok(());
    };
    if visible { view.show() } else { view.hide() }.map_err(|e| failed("show Google", e))
}

#[tauri::command]
pub async fn google_back(app: AppHandle) -> Result<()> {
    existing(&app)?
        .eval("history.back()")
        .map_err(|e| failed("back", e))
}

#[tauri::command]
pub async fn google_in_browser(app: AppHandle) -> Result<()> {
    child_view::in_browser(&existing(&app)?)
}

/// Closes Google and gives the keyboard back to the book.
#[tauri::command]
pub async fn google_close(app: AppHandle) -> Result<()> {
    if let Some(view) = app.get_webview(LABEL) {
        view.close().map_err(|e| failed("close Google", e))?;
    }
    match app.get_webview("main") {
        Some(page) => page.set_focus().map_err(|e| failed("focus the book", e)),
        None => Ok(()),
    }
}

/// Keys pressed inside Google never reach Readmax's page, so the page hears
/// about Escape from here.
#[cfg(windows)]
mod escape {
    use tauri::{Emitter, EventTarget, Manager, Webview};
    use webview2_com::AcceleratorKeyPressedEventHandler;
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        COREWEBVIEW2_KEY_EVENT_KIND, COREWEBVIEW2_KEY_EVENT_KIND_KEY_DOWN,
    };

    use crate::child_view::failed;
    use crate::error::Result;

    /// VK_ESCAPE.
    const ESCAPE: u32 = 0x1B;

    pub fn listen(view: &Webview) -> Result<()> {
        let app = view.app_handle().clone();
        view.with_webview(move |platform| {
            let handler = AcceleratorKeyPressedEventHandler::create(Box::new(move |_, args| {
                let Some(args) = args else {
                    return Ok(());
                };
                let mut kind = COREWEBVIEW2_KEY_EVENT_KIND::default();
                let mut key = 0;
                // SAFETY: WebView2 passes live event arguments, and both
                // pointers are to locals that outlive the calls.
                unsafe {
                    args.KeyEventKind(&mut kind)?;
                    args.VirtualKey(&mut key)?;
                }
                if kind == COREWEBVIEW2_KEY_EVENT_KIND_KEY_DOWN && key == ESCAPE {
                    // SAFETY: as above.
                    unsafe { args.SetHandled(true)? };
                    if let Err(e) = app.emit_to(EventTarget::webview("main"), "google-escape", ()) {
                        log::warn!("GOOGLE could not tell the page about Escape: {e}");
                    }
                }
                Ok(())
            }));
            let mut token = 0;
            // SAFETY: Tauri runs this on the main thread with a live
            // controller. The handler goes away with the web view.
            if let Err(e) = unsafe {
                platform
                    .controller()
                    .add_AcceleratorKeyPressed(&handler, &mut token)
            } {
                log::warn!("GOOGLE cannot listen for Escape: {e}");
            }
        })
        .map_err(|e| failed("listen for Escape", e))
    }
}
