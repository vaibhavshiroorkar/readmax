//! Pairing: a 6-digit code, good for 5 minutes and 5 tries, trades for a
//! long token. Tokens are kept by the caller (SQLite).

use std::time::{Duration, Instant};

pub const CODE_LIFE: Duration = Duration::from_secs(300);
pub const MAX_TRIES: u32 = 5;

pub struct Pairing {
    code: String,
    made: Instant,
    tries: u32,
}

#[derive(Debug, PartialEq)]
pub enum Refused {
    Wrong,
    Expired,
    TooManyTries,
}

impl Pairing {
    pub fn new(code: String, now: Instant) -> Self {
        Self {
            code,
            made: now,
            tries: 0,
        }
    }

    pub fn code(&self) -> &str {
        &self.code
    }

    /// Ok when `guess` matches; the code is then spent.
    pub fn check(&mut self, guess: &str, now: Instant) -> Result<(), Refused> {
        if self.tries >= MAX_TRIES {
            return Err(Refused::TooManyTries);
        }
        if self.code.is_empty() || now.duration_since(self.made) > CODE_LIFE {
            return Err(Refused::Expired);
        }
        if guess != self.code {
            self.tries += 1;
            return Err(Refused::Wrong);
        }
        self.code.clear();
        Ok(())
    }
}

fn random<const N: usize>() -> [u8; N] {
    let mut b = [0u8; N];
    getrandom::fill(&mut b).expect("the OS random source failed");
    b
}

pub fn new_code() -> String {
    // Modulo bias over 2^32 is under one part in 4000: harmless for a code
    // that also expires and allows 5 tries.
    format!("{:06}", u32::from_le_bytes(random::<4>()) % 1_000_000)
}

pub fn new_token() -> String {
    use base64::Engine;
    base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(random::<32>())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn right_code_pairs_once() {
        let t = Instant::now();
        let mut p = Pairing::new("123456".into(), t);
        assert_eq!(p.check("123456", t), Ok(()));
        assert_eq!(p.check("123456", t), Err(Refused::Expired));
    }

    #[test]
    fn code_expires() {
        let t = Instant::now();
        let mut p = Pairing::new("123456".into(), t);
        assert_eq!(
            p.check("123456", t + CODE_LIFE + Duration::from_secs(1)),
            Err(Refused::Expired)
        );
    }

    #[test]
    fn five_wrong_tries_burn_the_code() {
        let t = Instant::now();
        let mut p = Pairing::new("123456".into(), t);
        for _ in 0..MAX_TRIES {
            assert_eq!(p.check("000000", t), Err(Refused::Wrong));
        }
        assert_eq!(p.check("123456", t), Err(Refused::TooManyTries));
    }

    #[test]
    fn codes_and_tokens_have_the_right_shape() {
        let c = new_code();
        assert_eq!(c.len(), 6);
        assert!(c.chars().all(|ch| ch.is_ascii_digit()));
        let a = new_token();
        assert!(a.len() >= 43);
        assert_ne!(a, new_token());
    }
}
