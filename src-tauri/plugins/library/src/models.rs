use serde::{Deserialize, Serialize};

/// A folder tree or a single file the user granted lasting access to.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Picked {
    /// On Android, a `content://` tree or document URI. None when the user
    /// cancelled.
    pub uri: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UriArgs {
    pub uri: String,
}

/// A folder under the phone's shared storage, such as `Documents/Readmax`.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StartInArgs {
    pub start_in: String,
}

/// The color behind Android's status and navigation bars, so they match the
/// page. `light` asks for dark bar icons.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BarsArgs {
    /// `#rrggbb`.
    pub color: String,
    pub light: bool,
}

/// What the reader asks of the device while a book is open.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReaderModeArgs {
    /// Keep the screen on.
    pub keep_awake: bool,
    /// Volume keys turn pages; the plugin sends a `volumeKey` event.
    pub volume_keys: bool,
    pub orientation: Orientation,
}

/// How the screen is held. `Auto` follows the phone.
#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Orientation {
    Auto,
    Portrait,
    Landscape,
}

/// `interactive`: show Google's screens when consent is needed.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuthorizeArgs {
    #[serde(default)]
    pub interactive: bool,
    /// Also ask for the Readmax folder in My Drive (`drive.file`), which
    /// book sync needs.
    #[serde(default)]
    pub books: bool,
}

/// An access token for Drive; None when the user has not agreed yet.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GoogleToken {
    pub access_token: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TokenArgs {
    pub token: String,
}

/// The newest release's android.json, unparsed; the page checks it.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ApkReleaseInfo {
    pub json: String,
}

/// The APK to download and hand to Android's installer.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ApkArgs {
    pub url: String,
}

/// A Google search link to open over the app (Custom Tabs). Kotlin opens
/// only `https://www.google.com/search?q=` links.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WebArgs {
    pub url: String,
}

/// A web page or feed to fetch as text (catalogs).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HttpGetArgs {
    pub url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HttpText {
    /// After redirects.
    pub url: String,
    pub content_type: String,
    pub body: String,
}

/// A book to download into a folder grant (a tree URI), under `name`.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TreeDownloadArgs {
    pub url: String,
    pub tree: String,
    pub name: String,
    /// Send the cookies the Internet tab's WebView holds for the link: a
    /// site's download may need its login.
    pub cookies: bool,
    /// The WebView's own, so the site sees the same browser.
    pub user_agent: Option<String>,
}

/// The Internet tab's web view, in CSS pixels from the app page's top left.
#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub struct SiteBounds {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SiteArgs {
    pub url: String,
    pub bounds: SiteBounds,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SiteVisible {
    pub visible: bool,
}

/// The name the folder gave the file: it may add " (1)" to a taken name.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TreeSaved {
    pub name: String,
}

/// A finished download: its name in the folder, as above, and its URI.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TreeDownloaded {
    pub name: String,
    pub uri: String,
}

/// `installing`: Android's installer is open. `needsPermission`: the
/// "Install unknown apps" setting is open instead.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ApkInstall {
    pub status: String,
}

/// One child of a folder, as `DocumentsContract` reports it.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DocEntry {
    /// The child's document URI, under the same tree grant.
    pub uri: String,
    pub name: String,
    pub is_dir: bool,
    pub size: i64,
    /// Unix milliseconds, 0 when the provider does not say.
    pub mtime: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DirListing {
    pub entries: Vec<DocEntry>,
}

/// A read-only file descriptor, detached so the caller owns and closes it.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenedFile {
    pub fd: i32,
}

/// How to walk a folder tree. Both exist so M1 can measure which is faster.
#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ListMethod {
    /// androidx `DocumentFile.listFiles()`: simple, one query per child for type checks.
    DocumentFile,
    /// `DocumentsContract` child queries with a projection: one query per folder.
    DocumentsContract,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ListTreeArgs {
    pub uri: String,
    pub method: ListMethod,
}

/// Counts from one full walk, timed on the device (excludes IPC time).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TreeListing {
    pub files: u32,
    pub folders: u32,
    pub elapsed_ms: f64,
}

/// A PC sharing its library, and the 6-digit code it shows.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SharePairArgs {
    pub address: String,
    pub code: String,
}

/// The paired PC's feed URL and the certificate fingerprint now pinned.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SharePaired {
    pub url: String,
    pub fingerprint: String,
}

/// A file to copy into a folder tree: `from` is a file path or a content URI.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CopyIntoTreeArgs {
    pub from: String,
    pub tree: String,
    pub name: String,
}

/// One book to upload to Drive, resuming the session kept in `session_file`.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DriveUploadArgs {
    pub token: String,
    pub uri: String,
    pub size: u64,
    pub name: String,
    pub parent: String,
    pub hash: String,
    pub session_file: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DriveUploaded {
    pub id: String,
    pub md5: String,
}

/// The upload job's whole list as JSON (book_sync/queue.rs); None stops it.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UploadQueueArgs {
    pub queue: Option<String>,
    /// Without it the job waits for an unmetered network.
    pub mobile_data: bool,
}

/// One Drive file to download into `part`, carrying on from its length.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DriveDownloadArgs {
    pub token: String,
    pub file_id: String,
    pub size: u64,
    pub part: String,
}

/// Whether the network may cost money, and the free space for books.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeviceState {
    pub metered: bool,
    pub free_bytes: u64,
}

// My files: changes inside a folder tree. `tree` is the library folder's
// tree URI, on which Kotlin checks the write grant; `dir` and `uri` are
// documents under it.

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateFolderArgs {
    pub tree: String,
    pub dir: String,
    pub name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RenameDocumentArgs {
    pub tree: String,
    pub uri: String,
    pub name: String,
}

/// Moves `uri` from the folder `from` into `to`, which may be in another
/// tree (`to_tree`).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MoveDocumentArgs {
    pub tree: String,
    pub uri: String,
    pub from: String,
    pub to_tree: String,
    pub to: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InTreeArgs {
    pub tree: String,
    pub uri: String,
}

/// A file to copy into the folder `dir` of a tree.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CopyIntoArgs {
    pub from: String,
    pub tree: String,
    pub dir: String,
    pub name: String,
}

/// The document a change made or moved.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DocUri {
    pub uri: String,
}

/// Files picked in the system picker; empty when the user cancelled.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PickedMany {
    pub uris: Vec<String>,
}
