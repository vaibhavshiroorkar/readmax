//! Windows tray icon. Closing the window hides Readmax to the tray instead of
//! quitting, so the library watcher keeps running; Quit in the tray menu exits.
//! Settings can make the close button quit instead (`close_to_tray`).

use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{App, AppHandle, Manager, WindowEvent};

const MAIN: &str = "main";

pub fn setup(app: &mut App) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "open", "Open Readmax", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &quit])?;
    let icon = app
        .default_window_icon()
        .cloned()
        .ok_or_else(|| tauri::Error::AssetNotFound("window icon".into()))?;

    TrayIconBuilder::with_id("readmax")
        .icon(icon)
        .tooltip("Readmax")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "open" => show_main(app),
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main(tray.app_handle());
            }
        })
        .build(app)?;

    if let Some(window) = app.get_webview_window(MAIN) {
        let hidden = window.clone();
        window.on_window_event(move |event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                // Read at each close, so a change in Settings applies at once.
                if !crate::app_settings::current(hidden.app_handle()).close_to_tray {
                    return;
                }
                api.prevent_close();
                if let Err(e) = hidden.hide() {
                    log::error!("TRAY_HIDE_FAILED: {e}");
                }
            }
        });
    } else {
        log::error!("TRAY_NO_MAIN_WINDOW: closing will quit instead of hiding");
    }
    Ok(())
}

pub fn show_main(app: &AppHandle) {
    let Some(window) = app.get_webview_window(MAIN) else {
        log::error!("TRAY_NO_MAIN_WINDOW: nothing to show");
        return;
    };
    for result in [window.unminimize(), window.show(), window.set_focus()] {
        if let Err(e) = result {
            log::error!("TRAY_SHOW_FAILED: {e}");
        }
    }
}
