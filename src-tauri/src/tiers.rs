//! Tier list commands (core: store/tiers.rs). The page names books by hash.

use crate::books::commands::{SharedStore, lock, now_ms};
use crate::error::Result;
use crate::store::{TierList, Tiers};
use tauri::State;

#[tauri::command]
pub fn tier_lists(store: State<'_, SharedStore>) -> Result<Tiers> {
    Ok(lock(&store)?.tiers()?)
}

#[tauri::command]
pub fn create_tier_list(name: String, store: State<'_, SharedStore>) -> Result<TierList> {
    lock(&store)?.create_tier_list(&name, now_ms())
}

#[tauri::command]
pub fn rename_tier_list(id: String, name: String, store: State<'_, SharedStore>) -> Result<()> {
    lock(&store)?.rename_tier_list(&id, &name)
}

/// Renames or recolours one row. None keeps what the row has.
#[tauri::command]
pub fn change_tier_row(
    id: String,
    row: i64,
    name: Option<String>,
    colour: Option<i64>,
    store: State<'_, SharedStore>,
) -> Result<()> {
    lock(&store)?.change_tier_row(&id, row, name.as_deref(), colour)
}

#[tauri::command]
pub fn delete_tier_list(id: String, store: State<'_, SharedStore>) -> Result<()> {
    lock(&store)?.delete_tier_list(&id)
}

/// Returns how many of the books were new to the list.
#[tauri::command]
pub fn add_to_tier_list(
    id: String,
    hashes: Vec<String>,
    store: State<'_, SharedStore>,
) -> Result<usize> {
    lock(&store)?.add_to_tier_list(&id, &hashes)
}

/// Moves a book to a row, or with None to Not ranked, in front of `before`
/// or at the end.
#[tauri::command]
pub fn place_tier_book(
    id: String,
    hash: String,
    row: Option<i64>,
    before: Option<String>,
    store: State<'_, SharedStore>,
) -> Result<()> {
    lock(&store)?.place_tier_book(&id, &hash, row, before.as_deref())
}

#[tauri::command]
pub fn remove_from_tier_list(
    id: String,
    hash: String,
    store: State<'_, SharedStore>,
) -> Result<()> {
    lock(&store)?.remove_from_tier_list(&id, &hash)
}
