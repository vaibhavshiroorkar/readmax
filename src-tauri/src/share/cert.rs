//! The server's self-signed certificate. Made once and kept, so a paired
//! phone keeps trusting it; its SHA-256 is what the phone pins.

use sha2::{Digest, Sha256};
use std::path::Path;

pub struct Cert {
    pub der: Vec<u8>,
    pub key_der: Vec<u8>,
}

impl Cert {
    pub fn make() -> Result<Self, String> {
        let made = rcgen::generate_simple_self_signed(vec!["readmax.local".into()])
            .map_err(|e| format!("could not make the share certificate: {e}"))?;
        Ok(Self {
            der: made.cert.der().to_vec(),
            key_der: made.signing_key.serialize_der(),
        })
    }

    /// Reads `cert.der` and `key.der` in `dir`, making them on first use.
    pub fn load_or_make(dir: &Path) -> Result<Self, String> {
        let (cert, key) = (dir.join("share-cert.der"), dir.join("share-key.der"));
        if cert.exists() && key.exists() {
            let read = |p: &Path| std::fs::read(p).map_err(|e| format!("{}: {e}", p.display()));
            return Ok(Self {
                der: read(&cert)?,
                key_der: read(&key)?,
            });
        }
        let made = Self::make()?;
        std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
        std::fs::write(&key, &made.key_der).map_err(|e| e.to_string())?;
        std::fs::write(&cert, &made.der).map_err(|e| e.to_string())?;
        Ok(made)
    }

    pub fn fingerprint(&self) -> String {
        fingerprint(&self.der)
    }
}

/// Lowercase hex SHA-256 of a DER certificate.
pub fn fingerprint(der: &[u8]) -> String {
    Sha256::digest(der)
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_the_same_certificate_across_starts() {
        let dir = std::env::temp_dir().join(format!("readmax-cert-{}", std::process::id()));
        let a = Cert::load_or_make(&dir).unwrap();
        let b = Cert::load_or_make(&dir).unwrap();
        assert_eq!(a.fingerprint(), b.fingerprint());
        assert_eq!(a.fingerprint().len(), 64);
        std::fs::remove_dir_all(dir).unwrap();
    }
}
