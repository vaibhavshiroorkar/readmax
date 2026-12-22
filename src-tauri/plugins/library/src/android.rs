use serde::de::DeserializeOwned;
use tauri::{
    AppHandle, Runtime,
    plugin::{PluginApi, PluginHandle},
};

use crate::{
    ApkArgs, ApkInstall, ApkReleaseInfo, AuthorizeArgs, BarsArgs, CopyIntoTreeArgs, DeviceState,
    DirListing, DocEntry, DriveDownloadArgs, DriveUploadArgs, DriveUploaded, GoogleToken,
    HttpGetArgs, HttpText, ListTreeArgs, OpenedFile, Picked, ReaderModeArgs, Result, SharePairArgs,
    SharePaired, SiteArgs, SiteBounds, SiteVisible, StartInArgs, TokenArgs, TreeDownloadArgs,
    TreeDownloaded, TreeListing, TreeSaved, UploadQueueArgs, UriArgs, WebArgs,
};

use crate::{
    CopyIntoArgs, CreateFolderArgs, DocUri, InTreeArgs, MoveDocumentArgs, PickedMany,
    RenameDocumentArgs,
};

const PLUGIN_IDENTIFIER: &str = "com.readmax.library";

pub fn init<R: Runtime, C: DeserializeOwned>(
    _app: &AppHandle<R>,
    api: PluginApi<R, C>,
) -> Result<Library<R>> {
    let handle = api.register_android_plugin(PLUGIN_IDENTIFIER, "LibraryPlugin")?;
    Ok(Library(handle))
}

/// Calls into the Kotlin `LibraryPlugin`.
pub struct Library<R: Runtime>(PluginHandle<R>);

impl<R: Runtime> Library<R> {
    pub fn pick_folder(&self) -> Result<Picked> {
        Ok(self.0.run_mobile_plugin("pickFolder", ())?)
    }

    /// First launch: makes `start_in` (e.g. `Documents/Readmax`) and opens
    /// the folder picker inside it.
    pub fn pick_folder_in(&self, start_in: String) -> Result<Picked> {
        Ok(self
            .0
            .run_mobile_plugin("pickFolderIn", StartInArgs { start_in })?)
    }

    /// One or more book files, each with read access that outlasts a
    /// restart. The dialog plugin's picker grants access only until the app
    /// stops. Empty when the user cancels.
    pub fn pick_books(&self) -> Result<PickedMany> {
        Ok(self.0.run_mobile_plugin("pickBooks", ())?)
    }

    /// One font file. Readmax copies it at once, so unlike `pick_file` this
    /// keeps no lasting access.
    pub fn pick_font(&self) -> Result<Picked> {
        Ok(self.0.run_mobile_plugin("pickFont", ())?)
    }

    pub fn list_tree(&self, args: ListTreeArgs) -> Result<TreeListing> {
        Ok(self.0.run_mobile_plugin("listTree", args)?)
    }

    pub fn set_bars(&self, args: BarsArgs) -> Result<()> {
        Ok(self.0.run_mobile_plugin("setBars", args)?)
    }

    pub fn set_reader_mode(&self, args: ReaderModeArgs) -> Result<()> {
        Ok(self.0.run_mobile_plugin("setReaderMode", args)?)
    }

    pub fn google_authorize(&self, args: AuthorizeArgs) -> Result<GoogleToken> {
        Ok(self.0.run_mobile_plugin("googleAuthorize", args)?)
    }

    pub fn google_clear_token(&self, args: TokenArgs) -> Result<()> {
        Ok(self.0.run_mobile_plugin("googleClearToken", args)?)
    }

    /// Opens a Google search in a Chrome tab over Readmax.
    pub fn open_web(&self, args: WebArgs) -> Result<()> {
        Ok(self.0.run_mobile_plugin("openWeb", args)?)
    }

    pub fn check_apk_update(&self) -> Result<ApkReleaseInfo> {
        Ok(self.0.run_mobile_plugin("checkApkUpdate", ())?)
    }

    pub fn install_apk(&self, args: ApkArgs) -> Result<ApkInstall> {
        Ok(self.0.run_mobile_plugin("installApk", args)?)
    }

    /// Blocking: pairs with a PC sharing its library.
    pub fn share_pair(&self, args: SharePairArgs) -> Result<SharePaired> {
        Ok(self.0.run_mobile_plugin("sharePair", args)?)
    }

    /// Blocking: a catalog feed, through Android's own HTTP stack.
    pub fn http_get(&self, args: HttpGetArgs) -> Result<HttpText> {
        Ok(self.0.run_mobile_plugin("httpGet", args)?)
    }

    /// Blocking: downloads a book into a folder grant, reporting
    /// `downloadProgress` events as `{ url, percent }`.
    pub fn download_to_tree(&self, args: TreeDownloadArgs) -> Result<TreeDownloaded> {
        Ok(self.0.run_mobile_plugin("downloadToTree", args)?)
    }

    /// The Internet tab: shows a site in a WebView over the app, at
    /// `bounds`. Downloads come back as `siteDownload` events.
    pub fn open_site(&self, args: SiteArgs) -> Result<()> {
        Ok(self.0.run_mobile_plugin("openSite", args)?)
    }

    pub fn site_bounds(&self, bounds: SiteBounds) -> Result<()> {
        Ok(self.0.run_mobile_plugin("siteBounds", bounds)?)
    }

    pub fn site_visible(&self, args: SiteVisible) -> Result<()> {
        Ok(self.0.run_mobile_plugin("siteVisible", args)?)
    }

    /// One page back in the site; false when it is on its first page.
    pub fn site_back(&self) -> Result<bool> {
        let went: WentBack = self.0.run_mobile_plugin("siteBack", ())?;
        Ok(went.went_back)
    }

    pub fn site_reload(&self) -> Result<()> {
        Ok(self.0.run_mobile_plugin("siteReload", ())?)
    }

    /// The site's current page in a Chrome tab, for sites that fail in
    /// the WebView.
    pub fn site_in_browser(&self) -> Result<()> {
        Ok(self.0.run_mobile_plugin("siteInBrowser", ())?)
    }

    pub fn close_site(&self) -> Result<()> {
        Ok(self.0.run_mobile_plugin("closeSite", ())?)
    }

    /// The children of one folder, a tree URI or a document URI under it.
    pub fn list_dir(&self, uri: &str) -> Result<DirListing> {
        Ok(self
            .0
            .run_mobile_plugin("listDir", UriArgs { uri: uri.into() })?)
    }

    pub fn open_file(&self, uri: &str) -> Result<OpenedFile> {
        Ok(self
            .0
            .run_mobile_plugin("openFile", UriArgs { uri: uri.into() })?)
    }

    /// Name, size and date of one document, from its provider.
    pub fn stat_file(&self, uri: &str) -> Result<DocEntry> {
        Ok(self
            .0
            .run_mobile_plugin("statFile", UriArgs { uri: uri.into() })?)
    }

    /// Opens the picker at a tree held read-only; true when the user
    /// allowed writing to that same tree.
    pub fn grant_write(&self, uri: &str) -> Result<bool> {
        let got: Granted = self
            .0
            .run_mobile_plugin("grantWrite", UriArgs { uri: uri.into() })?;
        Ok(got.granted)
    }

    /// Copies a file or a document into a tree; returns the name it got.
    pub fn copy_into_tree(&self, args: CopyIntoTreeArgs) -> Result<TreeSaved> {
        Ok(self.0.run_mobile_plugin("copyIntoTree", args)?)
    }

    // My files. Each blocks on the provider; run them off the main thread.

    pub fn create_folder(&self, args: CreateFolderArgs) -> Result<DocUri> {
        Ok(self.0.run_mobile_plugin("createFolder", args)?)
    }

    pub fn rename_document(&self, args: RenameDocumentArgs) -> Result<DocUri> {
        Ok(self.0.run_mobile_plugin("renameDocument", args)?)
    }

    pub fn move_document(&self, args: MoveDocumentArgs) -> Result<DocUri> {
        Ok(self.0.run_mobile_plugin("moveDocument", args)?)
    }

    pub fn delete_in_tree(&self, args: InTreeArgs) -> Result<()> {
        let _: Released = self.0.run_mobile_plugin("deleteInTree", args)?;
        Ok(())
    }

    pub fn copy_into(&self, args: CopyIntoArgs) -> Result<DocUri> {
        Ok(self.0.run_mobile_plugin("copyInto", args)?)
    }

    /// Several files, read once: Readmax copies them at once, so no lasting
    /// access is kept.
    pub fn pick_files(&self) -> Result<PickedMany> {
        Ok(self.0.run_mobile_plugin("pickFiles", ())?)
    }

    /// Books other apps sent with the open or share sheet since the last
    /// call. Each is handed out once.
    pub fn take_incoming(&self) -> Result<PickedMany> {
        Ok(self.0.run_mobile_plugin("takeIncoming", ())?)
    }

    pub fn delete_document(&self, args: UriArgs) -> Result<()> {
        let _: Released = self.0.run_mobile_plugin("deleteDocument", args)?;
        Ok(())
    }

    /// Blocks until the book is in Drive; run it off the main thread.
    pub fn drive_upload(&self, args: DriveUploadArgs) -> Result<DriveUploaded> {
        Ok(self.0.run_mobile_plugin("driveUpload", args)?)
    }

    /// Replaces the list the upload job works through, and schedules it.
    pub fn set_upload_queue(&self, args: UploadQueueArgs) -> Result<()> {
        let _: Released = self.0.run_mobile_plugin("setUploadQueue", args)?;
        Ok(())
    }

    pub fn drive_download(&self, args: DriveDownloadArgs) -> Result<()> {
        let _: Released = self.0.run_mobile_plugin("driveDownload", args)?;
        Ok(())
    }

    pub fn device_state(&self) -> Result<DeviceState> {
        Ok(self.0.run_mobile_plugin("deviceState", ())?)
    }

    /// Gives back the persisted read grant on a tree.
    pub fn release_folder(&self, uri: &str) -> Result<()> {
        let _: Released = self
            .0
            .run_mobile_plugin("releaseFolder", UriArgs { uri: uri.into() })?;
        Ok(())
    }
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct WentBack {
    went_back: bool,
}

#[derive(serde::Deserialize)]
struct Granted {
    granted: bool,
}

/// `releaseFolder` answers with an empty object.
#[derive(serde::Deserialize)]
struct Released {}
