//! Where the desktop refresh token lives: Windows Credential Manager, never
//! a file or the page.

use std::sync::Arc;

use keyring_core::{CredentialStore, Entry, Error as KeyringError};

const USER: &str = "google-refresh-token";

pub struct TokenStore {
    store: Arc<CredentialStore>,
    service: String,
}

impl TokenStore {
    /// `identifier`: the one the app runs under, so each build has its own
    /// sign-in.
    pub fn new(store: Arc<CredentialStore>, identifier: &str) -> Self {
        Self {
            store,
            service: identifier.to_string(),
        }
    }

    fn entry(&self) -> Result<Entry, KeyringError> {
        Entry::new_in_store(&self.store, &self.service, USER)
    }

    pub fn get(&self) -> Result<Option<String>, KeyringError> {
        match self.entry()?.get_password() {
            Ok(token) => Ok(Some(token)),
            Err(KeyringError::NoEntry) => Ok(None),
            Err(e) => Err(e),
        }
    }

    pub fn set(&self, token: &str) -> Result<(), KeyringError> {
        self.entry()?.set_password(token)
    }

    /// Deleting a token that is not there is fine: the goal is "gone".
    pub fn delete(&self) -> Result<(), KeyringError> {
        match self.entry()?.delete_credential() {
            Ok(()) | Err(KeyringError::NoEntry) => Ok(()),
            Err(e) => Err(e),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn store() -> TokenStore {
        TokenStore::new(
            keyring_core::mock::Store::new().unwrap(),
            "com.readmax.check",
        )
    }

    #[test]
    fn keeps_replaces_and_forgets_the_token() {
        let s = store();
        assert_eq!(s.get().unwrap(), None);
        s.set("one").unwrap();
        s.set("two").unwrap();
        assert_eq!(s.get().unwrap().as_deref(), Some("two"));
        s.delete().unwrap();
        assert_eq!(s.get().unwrap(), None);
        s.delete().unwrap();
    }

    #[test]
    fn builds_with_other_identifiers_do_not_see_each_others_sign_in() {
        let shared = keyring_core::mock::Store::new().unwrap();
        let installed = TokenStore::new(shared.clone(), "com.readmax.app");
        let test = TokenStore::new(shared, "com.readmax.check");
        installed.set("real").unwrap();
        assert_eq!(test.get().unwrap(), None);
        test.set("other").unwrap();
        test.delete().unwrap();
        assert_eq!(installed.get().unwrap().as_deref(), Some("real"));
    }

    /// Whether the entry has this name in Credential Manager. Nothing is read
    /// or written there; the crate shows the name only in its debug text.
    #[cfg(windows)]
    fn is_named(debug: bool, identifier: &str, name: &str) -> bool {
        let store = windows_native_keyring_store::Store::new().unwrap();
        let id = crate::identity::running_id(debug, identifier);
        let entry = TokenStore::new(store, &id).entry().unwrap();
        format!("{entry:?}").contains(&format!("target_name: {name:?}"))
    }

    /// Installs up to 0.5.6 saved the sign-in under this name. Another name
    /// here would sign everyone out on update.
    #[cfg(windows)]
    #[test]
    fn the_installed_app_keeps_the_entry_it_has() {
        assert!(is_named(
            false,
            "com.readmax.app",
            "google-refresh-token.com.readmax.app"
        ));
    }

    #[cfg(windows)]
    #[test]
    fn a_debug_build_with_the_real_identifier_has_another_entry() {
        assert!(is_named(
            true,
            "com.readmax.app",
            "google-refresh-token.com.readmax.app.debug"
        ));
    }
}
