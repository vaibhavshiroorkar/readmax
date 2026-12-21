use crate::error::Result;

#[cfg(desktop)]
use {super::Account, tauri::State};

#[cfg(not(desktop))]
fn android() -> crate::error::Error {
    crate::error::Error::Internal("Android signs in through the library plugin.".into())
}

#[cfg(desktop)]
#[tauri::command]
pub fn account_signed_in(account: State<'_, Account>) -> Result<bool> {
    account.signed_in()
}

#[cfg(desktop)]
#[tauri::command]
pub async fn account_sign_in(books: Option<bool>, account: State<'_, Account>) -> Result<()> {
    account.sign_in(books.unwrap_or(false)).await
}

#[cfg(desktop)]
#[tauri::command]
pub fn account_cancel_sign_in(account: State<'_, Account>) {
    account.cancel_sign_in();
}

/// An access token for Drive, or null when not signed in.
#[cfg(desktop)]
#[tauri::command]
pub async fn account_access_token(account: State<'_, Account>) -> Result<Option<String>> {
    account.access_token().await
}

/// True when Google confirmed it cancelled the token.
#[cfg(desktop)]
#[tauri::command]
pub async fn account_sign_out(account: State<'_, Account>) -> Result<bool> {
    account.sign_out().await
}

/// Signs a second account in for a switch, not yet in use; its token.
#[cfg(desktop)]
#[tauri::command]
pub async fn account_switch_begin(account: State<'_, Account>) -> Result<String> {
    account.switch_begin().await
}

/// The held account becomes the one in use. True when Google confirmed it
/// cancelled the old one.
#[cfg(desktop)]
#[tauri::command]
pub async fn account_switch_commit(account: State<'_, Account>) -> Result<bool> {
    account.switch_commit().await
}

#[cfg(desktop)]
#[tauri::command]
pub async fn account_switch_cancel(account: State<'_, Account>) -> Result<()> {
    account.switch_cancel().await
}

#[cfg(not(desktop))]
#[tauri::command]
pub async fn account_switch_begin() -> Result<String> {
    Err(android())
}

#[cfg(not(desktop))]
#[tauri::command]
pub async fn account_switch_commit() -> Result<bool> {
    Err(android())
}

#[cfg(not(desktop))]
#[tauri::command]
pub async fn account_switch_cancel() -> Result<()> {
    Err(android())
}

#[cfg(not(desktop))]
#[tauri::command]
pub fn account_signed_in() -> Result<bool> {
    Err(android())
}

#[cfg(not(desktop))]
#[tauri::command]
pub async fn account_sign_in(books: Option<bool>) -> Result<()> {
    let _ = books;
    Err(android())
}

#[cfg(not(desktop))]
#[tauri::command]
pub fn account_cancel_sign_in() {}

#[cfg(not(desktop))]
#[tauri::command]
pub async fn account_access_token() -> Result<Option<String>> {
    Err(android())
}

#[cfg(not(desktop))]
#[tauri::command]
pub async fn account_sign_out() -> Result<bool> {
    Err(android())
}
