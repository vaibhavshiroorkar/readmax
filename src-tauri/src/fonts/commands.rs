//! Commands for the fonts the user adds.

use super::{FontResult, MAX_FONT_BYTES, UserFont};
use crate::books::commands::blocking;
use crate::error::{Error, Result};
use std::io::Read;
use std::path::PathBuf;
use tauri::{AppHandle, Manager, ipc::Response};
#[cfg(desktop)]
use tauri_plugin_dialog::DialogExt;

fn fonts_dir(app: &AppHandle) -> Result<PathBuf> {
    let data = app
        .path()
        .app_data_dir()
        .map_err(|e| Error::Internal(format!("no app data folder: {e}")))?;
    Ok(data.join("fonts"))
}

/// Shows the system file dialog and adds the picked font. Null when the user
/// cancels.
#[tauri::command]
pub async fn pick_font(app: AppHandle) -> Result<Option<UserFont>> {
    let Some(file) = pick_font_file(app.clone()).await? else {
        return Ok(None);
    };
    let dir = fonts_dir(&app)?;
    blocking(move || {
        let mut bytes = Vec::new();
        // One byte past the limit is enough to know the file is too big.
        crate::library::source::open(&file)?
            .take(MAX_FONT_BYTES as u64 + 1)
            .read_to_end(&mut bytes)?;
        let font = super::add(&dir, &bytes)?;
        log::info!("FONTS added {} ({}, {})", font.family, font.weight, font.id);
        Ok(Some(font))
    })
    .await
}

#[cfg(desktop)]
async fn pick_font_file(app: AppHandle) -> Result<Option<String>> {
    let picked = blocking(move || {
        Ok(app
            .dialog()
            .file()
            .add_filter("Fonts", &["ttf", "otf"])
            .blocking_pick_file())
    })
    .await?;
    picked
        .map(|f| {
            f.into_path()
                .map(|p| p.display().to_string())
                .map_err(|e| Error::Internal(format!("unusable file path: {e}")))
        })
        .transpose()
}

#[cfg(mobile)]
async fn pick_font_file(app: AppHandle) -> Result<Option<String>> {
    use tauri_plugin_library::LibraryExt;
    let picked = blocking(move || {
        app.library()
            .pick_font()
            .map_err(|e| Error::Internal(format!("font picker: {e}")))
    })
    .await?;
    Ok(picked.uri)
}

async fn in_dir<T: Send + 'static>(
    app: &AppHandle,
    f: impl FnOnce(PathBuf) -> FontResult<T> + Send + 'static,
) -> Result<T> {
    let dir = fonts_dir(app)?;
    blocking(move || Ok(f(dir)?)).await
}

#[tauri::command]
pub async fn list_fonts(app: AppHandle) -> Result<Vec<UserFont>> {
    in_dir(&app, |dir| super::list(&dir)).await
}

#[tauri::command]
pub async fn read_font(id: String, app: AppHandle) -> Result<Response> {
    in_dir(&app, move |dir| super::read(&dir, &id))
        .await
        .map(Response::new)
}

#[tauri::command]
pub async fn remove_font(id: String, app: AppHandle) -> Result<()> {
    in_dir(&app, move |dir| super::remove(&dir, &id)).await
}
