//! Looking a word up: its own entries, then those of its base forms.

use rusqlite::{Connection, params};
use serde::Serialize;

use super::morphy;
use crate::error::Result;

#[derive(Debug, Serialize, PartialEq)]
pub struct Sense {
    pub definition: String,
    pub example: Option<String>,
}

#[derive(Debug, Serialize, PartialEq)]
pub struct Entry {
    pub lemma: String,
    /// "noun", "verb", "adjective" or "adverb".
    pub pos: &'static str,
    pub senses: Vec<Sense>,
}

#[derive(Debug, Serialize, PartialEq)]
pub struct Definition {
    /// The selection after clean-up, as the sheet's title.
    pub word: String,
    /// Empty when WordNet does not have the word.
    pub entries: Vec<Entry>,
}

fn pos_name(code: &str) -> &'static str {
    match code {
        "n" => "noun",
        "v" => "verb",
        // "s" is WordNet's satellite adjective: an adjective to readers.
        "a" | "s" => "adjective",
        "r" => "adverb",
        _ => "other",
    }
}

const POS_ORDER: [&str; 4] = ["noun", "verb", "adjective", "adverb"];

/// None when the selection is not a word (a number, punctuation, a
/// sentence).
pub fn define(db: &Connection, selection: &str) -> Result<Option<Definition>> {
    let Some(word) = morphy::normalize(selection) else {
        return Ok(None);
    };
    // Each lemma to show, with the one part of speech an irregular form
    // allows ("drew" is "draw" the verb, never the noun), or None for all.
    let mut lemmas: Vec<(String, Option<String>)> = Vec::new();
    let mut irregular = db.prepare_cached("SELECT lemma, pos FROM form WHERE form = ?1")?;
    let mut has = db.prepare_cached("SELECT 1 FROM sense WHERE lemma = ?1 LIMIT 1")?;
    let add = |lemma: String, pos: Option<String>, lemmas: &mut Vec<(String, Option<String>)>| {
        let same = |l: &(String, Option<String>)| l.0.eq_ignore_ascii_case(&lemma);
        match lemmas.iter_mut().find(|l| same(l)) {
            // Found both as itself and as a form: every part of speech.
            Some(existing) if existing.1 != pos => existing.1 = None,
            Some(_) => {}
            None => lemmas.push((lemma, pos)),
        }
    };
    if has.exists(params![word])? {
        add(word.clone(), None, &mut lemmas);
    }
    for row in irregular.query_map(params![word], |r| {
        Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?))
    })? {
        let (lemma, pos) = row?;
        add(lemma, Some(pos), &mut lemmas);
    }
    for candidate in morphy::candidates(&word).into_iter().skip(1) {
        if has.exists(params![candidate])? {
            add(candidate, None, &mut lemmas);
        }
    }

    let mut senses = db.prepare_cached(
        "SELECT lemma, pos, definition, example FROM sense WHERE lemma = ?1 ORDER BY rowid",
    )?;
    let mut entries: Vec<Entry> = Vec::new();
    for (lemma, only) in &lemmas {
        let mut found: Vec<Entry> = Vec::new();
        for row in senses.query_map(params![lemma], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, String>(2)?,
                r.get::<_, String>(3)?,
            ))
        })? {
            let (lemma, pos, definition, example) = row?;
            if only.as_ref().is_some_and(|o| pos_name(o) != pos_name(&pos)) {
                continue;
            }
            let pos = pos_name(&pos);
            let sense = Sense {
                definition,
                example: (!example.is_empty()).then_some(example),
            };
            match found.iter_mut().find(|e| e.pos == pos && e.lemma == lemma) {
                Some(entry) => entry.senses.push(sense),
                None => found.push(Entry {
                    lemma,
                    pos,
                    senses: vec![sense],
                }),
            }
        }
        found.sort_by_key(|e| POS_ORDER.iter().position(|p| *p == e.pos).unwrap_or(4));
        entries.extend(found);
    }
    Ok(Some(Definition { word, entries }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::dictionary::index;
    use flate2::{Compression, write::GzEncoder};
    use std::io::Write;

    const TABLE: &str = "# test\n\
w\trun\tn\ta score in baseball\t\n\
w\trun\tv\tmove fast by using one's feet\tDon't run\n\
w\trun\tv\tflee\t\n\
w\tstudy\tv\tlearn by reading\t\n\
w\tstudy\tn\ta room for reading\t\n\
w\tdark\ta\tdevoid of light\t\n\
w\tgo\tn\ta turn to play\t\n\
w\tgo\tv\tchange location\t\n\
f\twent\tgo\tv\n";

    fn db() -> (tempfile::TempDir, Connection) {
        let mut gz = GzEncoder::new(Vec::new(), Compression::fast());
        gz.write_all(TABLE.as_bytes()).unwrap();
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("d.sqlite");
        index::build(&gz.finish().unwrap(), &path).unwrap();
        let conn = Connection::open(&path).unwrap();
        (dir, conn)
    }

    fn summary(d: &Definition) -> Vec<(String, &'static str, usize)> {
        d.entries
            .iter()
            .map(|e| (e.lemma.clone(), e.pos, e.senses.len()))
            .collect()
    }

    #[test]
    fn defines_a_word_noun_first_senses_in_order() {
        let (_dir, db) = db();
        let d = define(&db, "Run").unwrap().unwrap();
        assert_eq!(
            summary(&d),
            vec![("run".into(), "noun", 1), ("run".into(), "verb", 2)]
        );
        assert_eq!(
            d.entries[1].senses[0].definition,
            "move fast by using one's feet"
        );
        assert_eq!(d.entries[1].senses[0].example.as_deref(), Some("Don't run"));
        assert_eq!(d.entries[1].senses[1].example, None);
    }

    #[test]
    fn finds_base_and_irregular_forms() {
        let (_dir, db) = db();
        assert_eq!(
            summary(&define(&db, "studies").unwrap().unwrap())[0].0,
            "study"
        );
        assert_eq!(
            summary(&define(&db, "running").unwrap().unwrap()),
            vec![("run".into(), "noun", 1), ("run".into(), "verb", 2)]
        );
        assert_eq!(
            summary(&define(&db, "darker").unwrap().unwrap()),
            vec![("dark".into(), "adjective", 1)]
        );
        assert_eq!(
            summary(&define(&db, "went,").unwrap().unwrap()),
            vec![("go".into(), "verb", 1)]
        );
    }

    #[test]
    fn says_when_a_word_is_missing_or_not_a_word() {
        let (_dir, db) = db();
        let d = define(&db, "zxqv").unwrap().unwrap();
        assert_eq!(d.word, "zxqv");
        assert!(d.entries.is_empty());
        assert_eq!(define(&db, "42").unwrap(), None);
    }

    #[test]
    fn a_malformed_table_fails_loudly() {
        let mut gz = GzEncoder::new(Vec::new(), Compression::fast());
        gz.write_all(b"w\tonly-two\n").unwrap();
        let dir = tempfile::tempdir().unwrap();
        let err = index::build(&gz.finish().unwrap(), &dir.path().join("d.sqlite")).unwrap_err();
        assert!(err.to_string().contains("line 1"));
        assert!(!dir.path().join("d.sqlite").exists());
    }
}
