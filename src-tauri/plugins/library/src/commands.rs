// Commands are async so they run on Tauri's thread pool: the Android calls
// block until the Kotlin side answers, which may wait on the folder picker.

use tauri::{AppHandle, Runtime, command};

use crate::{BarsArgs, LibraryExt, ListTreeArgs, PickedFolder, Result, TreeListing};

#[command]
pub(crate) async fn pick_folder<R: Runtime>(app: AppHandle<R>) -> Result<PickedFolder> {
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
