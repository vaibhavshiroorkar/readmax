//! Library access for Readmax.
//!
//! On Android, folders come from the Storage Access Framework: the user picks a
//! folder tree once and the app keeps read access to that tree only. Desktop
//! support lands in M3; until then the commands return `Error::Unsupported`.

use tauri::{
    Manager, Runtime,
    plugin::{Builder, TauriPlugin},
};

mod commands;
mod error;
mod models;

#[cfg(target_os = "android")]
mod android;
#[cfg(not(target_os = "android"))]
mod unsupported;

#[cfg(target_os = "android")]
use android::Library;
#[cfg(not(target_os = "android"))]
use unsupported::Library;

pub use error::{Error, Result};
pub use models::{
    ApkArgs, ApkInstall, ApkReleaseInfo, AuthorizeArgs, BarsArgs, CopyIntoTreeArgs, DeviceState,
    DirListing, DocEntry, DriveDownloadArgs, DriveUploadArgs, DriveUploaded, GoogleToken,
    HttpGetArgs, HttpText, ListMethod, ListTreeArgs, OpenedFile, Picked, ReaderModeArgs,
    SharePairArgs, SharePaired, SiteArgs, SiteBounds, SiteVisible, StartInArgs, TokenArgs,
    TreeDownloadArgs, TreeDownloaded, TreeListing, TreeSaved, UploadQueueArgs, UriArgs, WebArgs,
};
pub use models::{
    CopyIntoArgs, CreateFolderArgs, DocUri, InTreeArgs, MoveDocumentArgs, PickedMany,
    RenameDocumentArgs,
};

/// Access the plugin from any Tauri manager (app, window, webview).
pub trait LibraryExt<R: Runtime> {
    fn library(&self) -> &Library<R>;
}

impl<R: Runtime, T: Manager<R>> LibraryExt<R> for T {
    fn library(&self) -> &Library<R> {
        self.state::<Library<R>>().inner()
    }
}

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("library")
        .invoke_handler(tauri::generate_handler![
            commands::pick_folder,
            commands::list_tree,
            commands::set_bars,
            commands::set_reader_mode,
            commands::check_apk_update,
            commands::install_apk,
            commands::google_authorize,
            commands::google_clear_token
        ])
        .setup(|app, api| {
            #[cfg(target_os = "android")]
            let library = android::init(app, api)?;
            #[cfg(not(target_os = "android"))]
            let library = unsupported::init(app, api);
            app.manage(library);
            Ok(())
        })
        .build()
}
