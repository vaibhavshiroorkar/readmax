//! Where the desktop refresh token lives: Windows Credential Manager, never
//! a file or the page.

use std::sync::Arc;

use keyring_core::{CredentialStore, Entry, Error as KeyringError};

const SERVICE: &str = "com.readmax.app";
const USER: &str = "google-refresh-token";

pub struct TokenStore(Arc<CredentialStore>);

impl TokenStore {
    pub fn new(store: Arc<CredentialStore>) -> Self {
        Self(store)
    }

    fn entry(&self) -> Result<Entry, KeyringError> {
        Entry::new_in_store(&self.0, SERVICE, USER)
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
        TokenStore::new(keyring_core::mock::Store::new().unwrap())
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
}
