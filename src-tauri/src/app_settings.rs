//! App settings that Rust needs, kept in `app-settings.json` in the app data
//! folder. Reader settings stay in the page's localStorage; these are the
//! ones Rust acts on before or without the page, like what the close button
//! does.

use crate::error::{Error, Result};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{App, Manager, State};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct AppSettings {
    /// Windows: the close button hides Readmax to the tray instead of quitting.
    pub close_to_tray: bool,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            close_to_tray: true,
        }
    }
}

pub struct Shared {
    path: PathBuf,
    settings: Mutex<AppSettings>,
}

const FILE: &str = "app-settings.json";

/// Reads the file. A missing file means defaults; a damaged one is logged
/// and replaced by defaults on the next save, rather than stopping the app.
pub fn load(path: &Path) -> AppSettings {
    match std::fs::read_to_string(path) {
        Ok(text) => serde_json::from_str(&text).unwrap_or_else(|e| {
            log::error!(
                "APP_SETTINGS_DAMAGED: {} ({e}); using defaults",
                path.display()
            );
            AppSettings::default()
        }),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => AppSettings::default(),
        Err(e) => {
            log::error!(
                "APP_SETTINGS_UNREADABLE: {} ({e}); using defaults",
                path.display()
            );
            AppSettings::default()
        }
    }
}

pub fn save(path: &Path, settings: &AppSettings) -> Result<()> {
    let text = serde_json::to_string_pretty(settings)
        .map_err(|e| Error::Internal(format!("app settings: {e}")))?;
    // Write then rename, so a crash mid-write cannot leave half a file.
    let tmp = path.with_extension("json.tmp");
    std::fs::write(&tmp, text)?;
    std::fs::rename(&tmp, path)?;
    Ok(())
}

pub fn setup(app: &mut App) -> std::result::Result<(), Box<dyn std::error::Error>> {
    let dir = app.path().app_data_dir()?;
    std::fs::create_dir_all(&dir)?;
    let path = dir.join(FILE);
    let settings = load(&path);
    app.manage(Shared {
        path,
        settings: Mutex::new(settings),
    });
    Ok(())
}

fn lock(shared: &Shared) -> Result<std::sync::MutexGuard<'_, AppSettings>> {
    shared
        .settings
        .lock()
        .map_err(|_| Error::Internal("app settings lock poisoned".into()))
}

/// The current settings, for Rust code such as the tray (desktop only).
#[cfg(desktop)]
pub fn current(app: &tauri::AppHandle) -> AppSettings {
    match app
        .try_state::<Shared>()
        .map(|s| lock(&s).map(|g| g.clone()))
    {
        Some(Ok(settings)) => settings,
        Some(Err(e)) => {
            log::error!("APP_SETTINGS_LOCK: {e}; using defaults");
            AppSettings::default()
        }
        None => AppSettings::default(),
    }
}

#[tauri::command]
pub fn get_app_settings(shared: State<'_, Shared>) -> Result<AppSettings> {
    Ok(lock(&shared)?.clone())
}

#[tauri::command]
pub fn set_app_settings(settings: AppSettings, shared: State<'_, Shared>) -> Result<()> {
    let mut current = lock(&shared)?;
    save(&shared.path, &settings)?;
    *current = settings;
    Ok(())
}

/// The app id people install. Any other is a test build.
const RELEASE_ID: &str = "com.readmax.app";

/// What sync tells other devices about this one: the PC's name (Android's
/// model comes from the page), and whether this is a test build, so the
/// Account page can say which device is which.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DeviceInfo {
    name: Option<String>,
    test: bool,
}

pub fn is_test_build(debug: bool, identifier: &str) -> bool {
    debug || identifier != RELEASE_ID
}

#[tauri::command]
pub fn device_info(app: tauri::AppHandle) -> DeviceInfo {
    DeviceInfo {
        name: std::env::var("COMPUTERNAME")
            .ok()
            .filter(|n| !n.trim().is_empty()),
        test: is_test_build(cfg!(debug_assertions), &app.config().identifier),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_release_build_of_the_real_id_is_not_a_test_build() {
        assert!(!is_test_build(false, RELEASE_ID));
        assert!(is_test_build(true, RELEASE_ID));
        assert!(is_test_build(false, "com.readmax.check"));
    }

    fn temp_file(name: &str) -> PathBuf {
        let dir =
            std::env::temp_dir().join(format!("readmax-appset-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir.join(FILE)
    }

    #[test]
    fn a_missing_file_gives_defaults() {
        assert_eq!(load(&temp_file("missing")), AppSettings::default());
        assert!(AppSettings::default().close_to_tray);
    }

    #[test]
    fn settings_survive_a_save_and_load() {
        let path = temp_file("roundtrip");
        let quit = AppSettings {
            close_to_tray: false,
        };
        save(&path, &quit).unwrap();
        assert_eq!(load(&path), quit);
    }

    #[test]
    fn a_damaged_file_gives_defaults() {
        let path = temp_file("damaged");
        std::fs::write(&path, "{ not json").unwrap();
        assert_eq!(load(&path), AppSettings::default());
    }

    #[test]
    fn a_file_from_an_older_version_keeps_what_it_has() {
        let path = temp_file("older");
        std::fs::write(&path, "{}").unwrap();
        assert_eq!(load(&path), AppSettings::default());
    }
}
