//! The dictionary's SQLite index, built once from the embedded table into
//! the app data folder. It is written to a temporary file and renamed into
//! place, so a crash midway never leaves a half-built index behind.

use std::io::{BufRead, BufReader};
use std::path::Path;

use flate2::read::GzDecoder;
use rusqlite::{Connection, params};

use crate::error::{Error, Result};

const SCHEMA: &str = "
CREATE TABLE sense (lemma TEXT NOT NULL COLLATE NOCASE, pos TEXT NOT NULL,
                    definition TEXT NOT NULL, example TEXT NOT NULL);
CREATE TABLE form (form TEXT NOT NULL COLLATE NOCASE, lemma TEXT NOT NULL,
                   pos TEXT NOT NULL);
";
const INDEXES: &str = "
CREATE INDEX sense_lemma ON sense(lemma);
CREATE INDEX form_form ON form(form);
";

/// Builds the index at `path` from a gzipped table (make-dictionary.ts).
pub fn build(table_gz: &[u8], path: &Path) -> Result<()> {
    let partial = path.with_extension("partial");
    if partial.exists() {
        std::fs::remove_file(&partial)?;
    }
    let mut db = Connection::open(&partial)?;
    db.execute_batch(SCHEMA)?;
    let tx = db.transaction()?;
    {
        let mut sense = tx.prepare("INSERT INTO sense VALUES (?1, ?2, ?3, ?4)")?;
        let mut form = tx.prepare("INSERT INTO form VALUES (?1, ?2, ?3)")?;
        for (n, line) in BufReader::new(GzDecoder::new(table_gz)).lines().enumerate() {
            let line = line?;
            let cols: Vec<&str> = line.split('\t').collect();
            match cols.as_slice() {
                ["w", lemma, pos, definition, example] => {
                    sense.execute(params![lemma, pos, definition, example])?;
                }
                ["f", f, lemma, pos] => {
                    form.execute(params![f, lemma, pos])?;
                }
                _ if line.starts_with('#') => {}
                _ => {
                    return Err(Error::Internal(format!(
                        "dictionary table line {} is malformed: {line:?}",
                        n + 1
                    )));
                }
            }
        }
    }
    tx.commit()?;
    db.execute_batch(INDEXES)?;
    drop(db);
    std::fs::rename(&partial, path)?;
    Ok(())
}
