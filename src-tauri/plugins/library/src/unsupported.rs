// Desktop stand-in until M3 adds folder picking and scanning on Windows.

use std::marker::PhantomData;

use serde::de::DeserializeOwned;
use tauri::{AppHandle, Runtime, plugin::PluginApi};

use crate::{Error, ListTreeArgs, PickedFolder, Result, TreeListing};

pub fn init<R: Runtime, C: DeserializeOwned>(
    _app: &AppHandle<R>,
    _api: PluginApi<R, C>,
) -> Library<R> {
    Library(PhantomData)
}

pub struct Library<R: Runtime>(PhantomData<fn() -> R>);

impl<R: Runtime> Library<R> {
    pub fn pick_folder(&self) -> Result<PickedFolder> {
        Err(Error::Unsupported("Folder picking"))
    }

    pub fn list_tree(&self, _args: ListTreeArgs) -> Result<TreeListing> {
        Err(Error::Unsupported("Folder listing"))
    }
}
