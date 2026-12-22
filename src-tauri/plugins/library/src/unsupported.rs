// Desktop stand-in until M3 adds folder picking and scanning on Windows.

use std::marker::PhantomData;

use serde::de::DeserializeOwned;
use tauri::{AppHandle, Runtime, plugin::PluginApi};

use crate::{
    ApkArgs, ApkInstall, ApkReleaseInfo, AuthorizeArgs, BarsArgs, DirListing, DocEntry, Error,
    GoogleToken, HttpGetArgs, HttpText, ListTreeArgs, OpenedFile, Picked, ReaderModeArgs, Result,
    TokenArgs, TreeDownloadArgs, TreeDownloaded, TreeListing, TreeSaved, UploadQueueArgs, UriArgs,
};
use crate::{
    CopyIntoArgs, CreateFolderArgs, DocUri, InTreeArgs, MoveDocumentArgs, PickedMany,
    RenameDocumentArgs,
};
use crate::{CopyIntoTreeArgs, DeviceState, DriveDownloadArgs, DriveUploadArgs, DriveUploaded};

pub fn init<R: Runtime, C: DeserializeOwned>(
    _app: &AppHandle<R>,
    _api: PluginApi<R, C>,
) -> Library<R> {
    Library(PhantomData)
}

pub struct Library<R: Runtime>(PhantomData<fn() -> R>);

impl<R: Runtime> Library<R> {
    pub fn pick_folder(&self) -> Result<Picked> {
        Err(Error::Unsupported("Folder picking"))
    }

    pub fn pick_folder_in(&self, _start_in: String) -> Result<Picked> {
        Err(Error::Unsupported("Folder picking"))
    }

    pub fn pick_books(&self) -> Result<PickedMany> {
        Err(Error::Unsupported("File picking"))
    }

    pub fn pick_font(&self) -> Result<Picked> {
        Err(Error::Unsupported("Font picking"))
    }

    pub fn list_tree(&self, _args: ListTreeArgs) -> Result<TreeListing> {
        Err(Error::Unsupported("Folder listing"))
    }

    /// Desktop windows draw their own title bar; there is nothing to color.
    pub fn set_bars(&self, _args: BarsArgs) -> Result<()> {
        Ok(())
    }

    /// A PC has no volume keys to take, and its screen timeout is the
    /// user's own setting.
    pub fn set_reader_mode(&self, _args: ReaderModeArgs) -> Result<()> {
        Ok(())
    }

    /// Windows signs in through the app's own account commands.
    pub fn google_authorize(&self, _args: AuthorizeArgs) -> Result<GoogleToken> {
        Err(Error::Unsupported("Google sign-in through Play services"))
    }

    pub fn google_clear_token(&self, _args: TokenArgs) -> Result<()> {
        Err(Error::Unsupported("Google sign-in through Play services"))
    }

    /// Windows updates through the Tauri updater instead.
    pub fn check_apk_update(&self) -> Result<ApkReleaseInfo> {
        Err(Error::Unsupported("APK updates"))
    }

    pub fn install_apk(&self, _args: ApkArgs) -> Result<ApkInstall> {
        Err(Error::Unsupported("APK updates"))
    }

    /// Windows fetches catalogs with reqwest (src/catalog/desktop.rs).
    pub fn http_get(&self, _args: HttpGetArgs) -> Result<HttpText> {
        Err(Error::Unsupported("Kotlin HTTP"))
    }

    pub fn download_to_tree(&self, _args: TreeDownloadArgs) -> Result<TreeDownloaded> {
        Err(Error::Unsupported("Downloads into folder grants"))
    }

    pub fn list_dir(&self, _uri: &str) -> Result<DirListing> {
        Err(Error::Unsupported("Folder listing"))
    }

    pub fn open_file(&self, _uri: &str) -> Result<OpenedFile> {
        Err(Error::Unsupported("Opening content files"))
    }

    pub fn stat_file(&self, _uri: &str) -> Result<DocEntry> {
        Err(Error::Unsupported("Reading content files"))
    }

    pub fn release_folder(&self, _uri: &str) -> Result<()> {
        Err(Error::Unsupported("Releasing folder access"))
    }

    pub fn copy_into_tree(&self, _args: CopyIntoTreeArgs) -> Result<TreeSaved> {
        Err(Error::Unsupported("Folder trees"))
    }

    pub fn create_folder(&self, _args: CreateFolderArgs) -> Result<DocUri> {
        Err(Error::Unsupported("Folder trees"))
    }

    pub fn rename_document(&self, _args: RenameDocumentArgs) -> Result<DocUri> {
        Err(Error::Unsupported("Folder trees"))
    }

    pub fn move_document(&self, _args: MoveDocumentArgs) -> Result<DocUri> {
        Err(Error::Unsupported("Folder trees"))
    }

    pub fn delete_in_tree(&self, _args: InTreeArgs) -> Result<()> {
        Err(Error::Unsupported("Folder trees"))
    }

    pub fn copy_into(&self, _args: CopyIntoArgs) -> Result<DocUri> {
        Err(Error::Unsupported("Folder trees"))
    }

    pub fn pick_files(&self) -> Result<PickedMany> {
        Err(Error::Unsupported("Picking several files"))
    }

    pub fn take_incoming(&self) -> Result<PickedMany> {
        Err(Error::Unsupported("Books from other apps"))
    }

    pub fn delete_document(&self, _args: UriArgs) -> Result<()> {
        Err(Error::Unsupported("Folder trees"))
    }

    pub fn drive_upload(&self, _args: DriveUploadArgs) -> Result<DriveUploaded> {
        Err(Error::Unsupported("Drive uploads from the plugin"))
    }

    pub fn set_upload_queue(&self, _args: UploadQueueArgs) -> Result<()> {
        Err(Error::Unsupported("Uploads in the background"))
    }

    pub fn drive_download(&self, _args: DriveDownloadArgs) -> Result<()> {
        Err(Error::Unsupported("Drive downloads from the plugin"))
    }

    pub fn device_state(&self) -> Result<DeviceState> {
        Err(Error::Unsupported("Network state"))
    }
}
