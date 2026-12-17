//! Commands the page's sync engine (src/sync/) uses to read this device's
//! page turns and to apply other devices' newer ones.

use crate::books::commands::{SharedStore, lock, now_ms};
use crate::error::Result;
use crate::store::{LibraryChanges, LibraryState, OwnPosition, SyncedPosition};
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

/// Groups, their books and tags, for the page to turn into registers.
#[tauri::command]
pub fn sync_library_state(store: State<'_, SharedStore>) -> Result<LibraryState> {
    Ok(lock(&store)?.library_state()?)
}

/// Applies what the merge with other devices decided.
#[tauri::command]
pub fn sync_apply_library(changes: LibraryChanges, store: State<'_, SharedStore>) -> Result<()> {
    Ok(lock(&store)?.apply_library(&changes, now_ms())?)
}
