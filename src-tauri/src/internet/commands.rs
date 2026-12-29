use tauri::{AppHandle, State};

use super::Bounds;
use crate::books::commands::SharedStore;
use crate::catalog::name::check_url;
use crate::error::Result;

/// Opens `url` in the site web view under the page's bar. Downloads go to
/// the library folder `folder_id`; without one they are refused.
#[tauri::command]
pub async fn internet_open(
    url: String,
    folder_id: Option<i64>,
    bounds: Bounds,
    app: AppHandle,
    store: State<'_, SharedStore>,
) -> Result<()> {
    check_url(&url)?;
    let folder = match folder_id {
        Some(id) => Some(crate::catalog::commands::folder(&store, id)?),
        None => None,
    };
    platform::open(&app, url, folder, bounds).await
}

/// The page's bar or the window changed size.
#[tauri::command]
pub async fn internet_bounds(bounds: Bounds, app: AppHandle) -> Result<()> {
    platform::bounds(&app, bounds).await
}

/// Hides the web view while something of the page's own must show over
/// it (the side menu, another screen), and shows it again.
#[tauri::command]
pub async fn internet_visible(visible: bool, app: AppHandle) -> Result<()> {
    platform::visible(&app, visible).await
}

/// One page back in the site. False when there was none (Android only).
#[tauri::command]
pub async fn internet_back(app: AppHandle) -> Result<bool> {
    platform::back(&app).await
}

#[tauri::command]
pub async fn internet_reload(app: AppHandle) -> Result<()> {
    platform::reload(&app).await
}

#[tauri::command]
pub async fn internet_close(app: AppHandle) -> Result<()> {
    platform::close(&app).await
}

/// Opens the site's current page in the user's own browser, for a site
/// that does not work inside Readmax. The address comes from the web view,
/// not the page.
#[tauri::command]
pub async fn internet_in_browser(app: AppHandle) -> Result<()> {
    platform::in_browser(&app).await
}

/// Android: saves a download the site's WebView started into a library
/// folder, under a name this code picks, with the site's cookies. Then
/// rescans the folder so the book shows up.
#[cfg(mobile)]
#[tauri::command]
pub async fn internet_download(
    args: super::SiteDownload,
    app: AppHandle,
    store: State<'_, SharedStore>,
) -> Result<crate::catalog::Saved> {
    use super::name;
    use crate::error::Error;
    use tauri_plugin_library::{LibraryExt, TreeDownloadArgs};

    crate::catalog::name::check_url(&args.url)?;
    let folder = crate::catalog::commands::folder(&store, args.folder_id)?;
    let suggested = name::suggested_name(&args.url, args.disposition.as_deref());
    let file =
        name::book_file_name(&suggested, args.mime.as_deref(), &args.url).ok_or_else(|| {
            Error::Internal(format!(
                "{suggested} is not a book. Readmax saves {} files.",
                crate::books::formats::FORMAT_NAMES
            ))
        })?;
    let download = TreeDownloadArgs {
        url: args.url.clone(),
        tree: folder.path,
        name: file,
        cookies: true,
        user_agent: args.user_agent,
    };
    let saved = platform::call(&app, "download", move |a| {
        a.library().download_to_tree(download)
    })
    .await?;
    log::info!("INTERNET saved {} from {}", saved.name, args.url);
    let already =
        crate::library::problems::commands::finish_download(&app, folder.id, saved.uri).await?;
    Ok(crate::catalog::Saved {
        name: saved.name,
        already,
    })
}

#[cfg(desktop)]
mod platform {
    use std::path::PathBuf;

    use tauri::AppHandle;

    use super::super::{Bounds, desktop};
    use crate::error::{Error, Result};
    use crate::library::models::Folder;

    pub async fn open(
        app: &AppHandle,
        url: String,
        folder: Option<Folder>,
        bounds: Bounds,
    ) -> Result<()> {
        let url = url
            .parse()
            .map_err(|e| Error::Internal(format!("{url}: {e}")))?;
        let folder = folder.map(|f| (f.id, PathBuf::from(f.path)));
        desktop::open(app, url, folder, bounds)
    }

    pub async fn bounds(app: &AppHandle, bounds: Bounds) -> Result<()> {
        desktop::set_bounds(app, bounds)
    }

    pub async fn visible(app: &AppHandle, visible: bool) -> Result<()> {
        desktop::set_visible(app, visible)
    }

    pub async fn back(app: &AppHandle) -> Result<bool> {
        desktop::back(app)
    }

    pub async fn reload(app: &AppHandle) -> Result<()> {
        desktop::reload(app)
    }

    pub async fn close(app: &AppHandle) -> Result<()> {
        desktop::close(app)
    }

    pub async fn in_browser(app: &AppHandle) -> Result<()> {
        desktop::in_browser(app)
    }
}

#[cfg(mobile)]
mod platform {
    use tauri::AppHandle;
    use tauri_plugin_library::{LibraryExt, SiteArgs, SiteBounds, SiteVisible};

    use super::super::Bounds;
    use crate::books::commands::blocking;
    use crate::error::{Error, Result};
    use crate::library::models::Folder;

    fn site_bounds(b: Bounds) -> SiteBounds {
        SiteBounds {
            x: b.x,
            y: b.y,
            width: b.width,
            height: b.height,
        }
    }

    /// Runs one plugin call off the async runtime: they block on Kotlin.
    pub(super) async fn call<T: Send + 'static>(
        app: &AppHandle,
        what: &'static str,
        f: impl FnOnce(&AppHandle) -> tauri_plugin_library::Result<T> + Send + 'static,
    ) -> Result<T> {
        let app = app.clone();
        blocking(move || f(&app).map_err(|e| Error::Internal(format!("{what}: {e}")))).await
    }

    pub async fn open(
        app: &AppHandle,
        url: String,
        _folder: Option<Folder>,
        bounds: Bounds,
    ) -> Result<()> {
        // Android hands each download back to the page, which names the
        // folder then (internet_download).
        let args = SiteArgs {
            url,
            bounds: site_bounds(bounds),
        };
        call(app, "open site", move |a| a.library().open_site(args)).await
    }

    pub async fn bounds(app: &AppHandle, bounds: Bounds) -> Result<()> {
        let b = site_bounds(bounds);
        call(app, "place site", move |a| a.library().site_bounds(b)).await
    }

    pub async fn visible(app: &AppHandle, visible: bool) -> Result<()> {
        call(app, "show site", move |a| {
            a.library().site_visible(SiteVisible { visible })
        })
        .await
    }

    pub async fn back(app: &AppHandle) -> Result<bool> {
        call(app, "back", |a| a.library().site_back()).await
    }

    pub async fn reload(app: &AppHandle) -> Result<()> {
        call(app, "reload", |a| a.library().site_reload()).await
    }

    pub async fn close(app: &AppHandle) -> Result<()> {
        call(app, "close site", |a| a.library().close_site()).await
    }

    pub async fn in_browser(app: &AppHandle) -> Result<()> {
        call(app, "open in browser", |a| a.library().site_in_browser()).await
    }
}
