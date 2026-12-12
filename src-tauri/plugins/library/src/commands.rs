// Commands are async so they run on Tauri's thread pool: the Android calls
// block until the Kotlin side answers, which may wait on the folder picker.

use tauri::{AppHandle, Runtime, command};

use crate::{
    ApkArgs, ApkInstall, ApkReleaseInfo, AuthorizeArgs, BarsArgs, GoogleToken, LibraryExt,
    ListTreeArgs, Picked, ReaderModeArgs, Result, TokenArgs, TreeListing,
};

#[command]
pub(crate) async fn pick_folder<R: Runtime>(app: AppHandle<R>) -> Result<Picked> {
    app.library().pick_folder()
}

#[command]
pub(crate) async fn list_tree<R: Runtime>(
    app: AppHandle<R>,
    args: ListTreeArgs,
) -> Result<TreeListing> {
    app.library().list_tree(args)
}

#[command]
pub(crate) async fn set_bars<R: Runtime>(app: AppHandle<R>, args: BarsArgs) -> Result<()> {
    app.library().set_bars(args)
}

#[command]
pub(crate) async fn set_reader_mode<R: Runtime>(
    app: AppHandle<R>,
    args: ReaderModeArgs,
) -> Result<()> {
    app.library().set_reader_mode(args)
}

#[command]
pub(crate) async fn check_apk_update<R: Runtime>(app: AppHandle<R>) -> Result<ApkReleaseInfo> {
    app.library().check_apk_update()
}

#[command]
pub(crate) async fn install_apk<R: Runtime>(
    app: AppHandle<R>,
    args: ApkArgs,
) -> Result<ApkInstall> {
    app.library().install_apk(args)
}

#[command]
pub(crate) async fn google_authorize<R: Runtime>(
    app: AppHandle<R>,
    args: AuthorizeArgs,
) -> Result<GoogleToken> {
    app.library().google_authorize(args)
}

#[command]
pub(crate) async fn google_clear_token<R: Runtime>(
    app: AppHandle<R>,
    args: TokenArgs,
) -> Result<()> {
    app.library().google_clear_token(args)
}
