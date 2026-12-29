//! What Library problems lists. Mending them needs files on a disk and lives
//! in `problems.rs`.

use crate::error::Result;
use crate::store::{ExtraCopies, Failure, Store};
use serde::Serialize;

#[derive(Debug, Serialize)]
pub struct Problems {
    pub failures: Vec<Failure>,
    pub extras: Vec<ExtraCopies>,
}

pub fn list(store: &Store) -> Result<Problems> {
    Ok(Problems {
        failures: store.failures()?,
        extras: store.extra_copies()?,
    })
}
