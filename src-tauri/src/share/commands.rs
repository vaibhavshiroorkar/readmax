//! Commands for the share screen (Windows) and for pairing (Android).

use crate::error::{Error, Result};
use serde::Serialize;
use tauri::AppHandle;

#[derive(Debug, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ShareStatus {
    pub on: bool,
    pub folders: Vec<i64>,
    /// "192.168.1.20:41751", for the phone to type.
    pub address: Option<String>,
    pub code: Option<String>,
    /// The certificate's SHA-256 start, grouped, to compare on the phone.
    pub fingerprint: Option<String>,
    pub devices: usize,
}

#[derive(Debug, Serialize)]
pub struct Paired {
    pub url: String,
    pub fingerprint: String,
}

/// Groups the first 16 hex digits: "ab12 cd34 ef56 7890".
pub fn short_fingerprint(full: &str) -> String {
    full.as_bytes()
        .chunks(4)
        .take(4)
        .map(|c| String::from_utf8_lossy(c).into_owned())
        .collect::<Vec<_>>()
        .join(" ")
}

#[cfg(desktop)]
pub use desktop::*;

#[cfg(desktop)]
mod desktop {
    use super::*;
    use crate::books::commands::{SharedStore, lock};
    use crate::share::cert::Cert;
    use crate::share::library::{self, StoreLibrary};
    use crate::share::server::{self, Running};
    use std::sync::{Arc, Mutex};
    use tauri::{Manager, State};

    /// The port the share screen tries first; a free one if it is taken.
    const PORT: u16 = 41751;

    #[derive(Default)]
    pub struct ShareState(Mutex<Option<(Running, String)>>);

    /// This PC's address on the home network: the interface the OS would
    /// route outside through. Connecting UDP sends no packet.
    fn lan_ip() -> Option<std::net::IpAddr> {
        let socket = std::net::UdpSocket::bind("0.0.0.0:0").ok()?;
        socket.connect("192.0.2.1:9").ok()?;
        Some(socket.local_addr().ok()?.ip())
    }

    fn status(app: &AppHandle, share: &ShareState) -> Result<ShareStatus> {
        let store = app.state::<SharedStore>();
        let s = lock(&store)?;
        let folders = library::list::<i64>(&s, library::FOLDERS)?;
        let devices = library::list::<String>(&s, library::TOKENS)?.len();
        let running = share
            .0
            .lock()
            .map_err(|_| Error::Internal("share lock poisoned".into()))?;
        Ok(match running.as_ref() {
            Some((r, fp)) => ShareStatus {
                on: true,
                folders,
                address: lan_ip().map(|ip| format!("{ip}:{}", r.port)),
                code: Some(r.code()),
                fingerprint: Some(short_fingerprint(fp)),
                devices,
            },
            None => ShareStatus {
                folders,
                devices,
                ..Default::default()
            },
        })
    }

    #[tauri::command]
    pub fn share_status(app: AppHandle, share: State<'_, ShareState>) -> Result<ShareStatus> {
        status(&app, &share)
    }

    #[tauri::command]
    pub async fn share_set(
        app: AppHandle,
        share: State<'_, ShareState>,
        on: bool,
        folders: Vec<i64>,
    ) -> Result<ShareStatus> {
        {
            let store = app.state::<SharedStore>();
            library::set_list(&*lock(&store)?, library::FOLDERS, &folders)?;
        }
        let is_on = share
            .0
            .lock()
            .map_err(|_| Error::Internal("share lock poisoned".into()))?
            .is_some();
        if on && !is_on {
            let dir = tauri::Manager::path(&app)
                .app_data_dir()
                .map_err(|e| Error::Internal(e.to_string()))?;
            let cert = Cert::load_or_make(&dir).map_err(Error::Internal)?;
            let lib = Arc::new(StoreLibrary(app.clone()));
            let running = match server::start(lib.clone(), &cert, &format!("0.0.0.0:{PORT}")).await
            {
                Ok(r) => r,
                Err(e) => {
                    log::warn!("SHARE port {PORT} taken, using a free one: {e}");
                    server::start(lib, &cert, "0.0.0.0:0")
                        .await
                        .map_err(Error::Internal)?
                }
            };
            log::info!("SHARE on, port {}", running.port);
            *share
                .0
                .lock()
                .map_err(|_| Error::Internal("share lock poisoned".into()))? =
                Some((running, cert.fingerprint()));
        } else if !on && is_on {
            share
                .0
                .lock()
                .map_err(|_| Error::Internal("share lock poisoned".into()))?
                .take();
            log::info!("SHARE off");
        }
        status(&app, &share)
    }

    #[tauri::command]
    pub fn share_new_code(app: AppHandle, share: State<'_, ShareState>) -> Result<ShareStatus> {
        if let Some((r, _)) = share
            .0
            .lock()
            .map_err(|_| Error::Internal("share lock poisoned".into()))?
            .as_ref()
        {
            r.new_code();
        }
        status(&app, &share)
    }

    #[tauri::command]
    pub fn share_forget_devices(
        app: AppHandle,
        share: State<'_, ShareState>,
    ) -> Result<ShareStatus> {
        {
            let store = app.state::<SharedStore>();
            library::set_list::<String>(&*lock(&store)?, library::TOKENS, &[])?;
        }
        log::info!("SHARE forgot all paired devices");
        status(&app, &share)
    }

    #[tauri::command]
    pub async fn share_pair(_address: String, _code: String) -> Result<Paired> {
        Err(Error::Internal(
            "Pairing with a PC is for the phone.".into(),
        ))
    }
}

#[cfg(mobile)]
pub use mobile::*;

#[cfg(mobile)]
mod mobile {
    use super::*;

    #[tauri::command]
    pub async fn share_pair(app: AppHandle, address: String, code: String) -> Result<Paired> {
        use tauri_plugin_library::{LibraryExt, SharePairArgs};
        let got = crate::books::commands::blocking(move || {
            app.library()
                .share_pair(SharePairArgs { address, code })
                .map_err(|e| Error::Internal(e.to_string()))
        })
        .await?;
        log::info!("SHARE paired with {}", got.url);
        Ok(Paired {
            url: got.url,
            fingerprint: short_fingerprint(&got.fingerprint),
        })
    }

    #[tauri::command]
    pub fn share_status() -> Result<ShareStatus> {
        Ok(ShareStatus::default())
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn groups_the_fingerprint_start() {
        assert_eq!(
            super::short_fingerprint("ab12cd34ef567890ffff"),
            "ab12 cd34 ef56 7890"
        );
    }
}
