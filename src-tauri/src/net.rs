//! Shared setup for HTTP from Rust (desktop only: Android uses Kotlin).

use std::sync::Once;

/// reqwest is built without a bundled crypto provider (rustls-no-provider);
/// rustls's ring provider is already in the app, so install it once.
pub fn install_crypto_provider() {
    static ONCE: Once = Once::new();
    ONCE.call_once(|| {
        if rustls::crypto::CryptoProvider::get_default().is_none() {
            // rustls 0.23.48 deprecates ring for lacking post-quantum key
            // exchange. The only provider with it is aws-lc-rs, a C library
            // that is hard to build here; Tauri's updater makes the same
            // call. Err only means another thread installed one first.
            #[allow(deprecated)]
            let _ = rustls::crypto::ring::default_provider().install_default();
        }
    });
}
