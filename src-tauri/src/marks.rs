//! Commands for the marks in books (src/reader/marks/marksApi.ts).

use crate::books::commands::{SharedStore, lock};
use crate::error::Result;
use crate::store::{Mark, MarksState};
use tauri::State;

#[tauri::command]
pub fn book_marks(hash: String, store: State<'_, SharedStore>) -> Result<Vec<Mark>> {
    Ok(lock(&store)?.book_marks(&hash)?)
}

/// Returns the hashes of the books whose marks changed.
#[tauri::command]
pub fn save_marks(marks: Vec<Mark>, store: State<'_, SharedStore>) -> Result<Vec<String>> {
    Ok(lock(&store)?.save_marks(&marks)?)
}

#[tauri::command]
pub fn sync_marks_state(store: State<'_, SharedStore>) -> Result<MarksState> {
    Ok(lock(&store)?.marks_state()?)
}

#[tauri::command]
pub fn sync_forget_deleted_marks(store: State<'_, SharedStore>) -> Result<()> {
    Ok(lock(&store)?.forget_deleted_marks()?)
}
