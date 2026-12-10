use serde::de::DeserializeOwned;
use tauri::{
    AppHandle, Runtime,
    plugin::{PluginApi, PluginHandle},
};

use crate::{ListTreeArgs, PickedFolder, Result, TreeListing};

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
    pub fn pick_folder(&self) -> Result<PickedFolder> {
        Ok(self.0.run_mobile_plugin("pickFolder", ())?)
    }

    pub fn list_tree(&self, args: ListTreeArgs) -> Result<TreeListing> {
        Ok(self.0.run_mobile_plugin("listTree", args)?)
    }
}
