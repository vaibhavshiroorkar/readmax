//! Commands the page's sync engine (src/sync/) uses to read this device's
//! page turns and to apply other devices' newer ones.

use crate::books::commands::{SharedStore, lock};
use crate::error::Result;
use crate::store::{OwnPosition, SyncedPosition};
use tauri::State;

#[tauri::command]
pub fn sync_own_positions(store: State<'_, SharedStore>) -> Result<Vec<OwnPosition>> {
    Ok(lock(&store)?.own_positions()?)
}

/// Returns the hashes of the books whose place moved.
#[tauri::command]
pub fn sync_apply_positions(
    positions: Vec<SyncedPosition>,
    store: State<'_, SharedStore>,
) -> Result<Vec<String>> {
    Ok(lock(&store)?.apply_positions(&positions)?)
}
