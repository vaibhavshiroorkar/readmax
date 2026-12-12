use tauri::State;

use super::{Definition, Dictionary};
use crate::error::{Error, Result};

/// The meanings of a selected word, or null when the selection is not a
/// word. Runs off the main thread: the first call builds the index.
#[tauri::command]
pub async fn define_word(
    word: String,
    dictionary: State<'_, Dictionary>,
) -> Result<Option<Definition>> {
    let dictionary = dictionary.inner().clone();
    tauri::async_runtime::spawn_blocking(move || dictionary.define(&word))
        .await
        .map_err(|e| Error::Internal(format!("dictionary lookup: {e}")))?
}
