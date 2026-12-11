//! Series guesses for books whose files carry no series metadata. Embedded
//! metadata (EPUB3, Calibre, ComicInfo) always wins; these run after it:
//!
//! 1. Filename: two or more files in one folder share a name apart from a
//!    number ("Saga 01.cbz", "Saga 02.cbz" -> Saga #1, #2). One file alone is
//!    not enough: "Catch 22.epub" is not book 22 of "Catch".
//! 2. Folder: every book in a non-root folder starts with a number
//!    ("Wheel of Time/01 The Eye of the World.epub") -> the folder is the series.

use super::meta::SeriesInfo;
use regex::Regex;
use std::sync::LazyLock;

/// "Name 01", "Name v2", "Name - Vol. 3", "Name #4.5", "Name (2019) (Digital)".
/// The number needs a separator or marker before it, so "Report 2026" does not
/// split into "Report 2" and 26.
static TRAILING: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(
        r"(?i)^(?P<name>.*?[^\s_.\-#])(?:[\s_.\-]+(?:#|v|vol\.?|volume|book|issue|no\.?|part)?|#|v|vol\.?)\s*0*(?P<num>\d{1,3}(?:\.\d+)?)$",
    )
    .unwrap()
});
/// "01 Title", "1 - Title", "02. Title", "3) Title". Up to 3 digits: "1984" is a title.
static LEADING: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^0*(?P<num>\d{1,3}(?:\.\d+)?)(?:\s*[-_.)\]]\s*|\s+)\S").unwrap());
static BRACKETS: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?:\s*[\(\[][^\)\]]*[\)\]])+\s*$").unwrap());

fn stem(file_name: &str) -> &str {
    file_name.rsplit_once('.').map_or(file_name, |(s, _)| s)
}

/// Splits "Saga 02 (2013)" into ("Saga", 2).
fn trailing_number(file_name: &str) -> Option<(String, f64)> {
    let s = BRACKETS.replace(stem(file_name), "");
    let c = TRAILING.captures(s.trim())?;
    let name = c["name"].replace('_', " ").trim().to_owned();
    Some((name, c["num"].parse().ok()?))
}

fn leading_number(file_name: &str) -> Option<f64> {
    LEADING.captures(stem(file_name))?["num"].parse().ok()
}

fn key(name: &str) -> String {
    name.split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase()
}

/// `siblings` are the book file names in the same folder, including this one.
/// `folder` is that folder's name, or None for a watched folder's root.
pub fn guess(file_name: &str, siblings: &[&str], folder: Option<&str>) -> Option<SeriesInfo> {
    if let Some((name, index)) = trailing_number(file_name) {
        let k = key(&name);
        let same = siblings
            .iter()
            .filter(|s| trailing_number(s).is_some_and(|(n, _)| key(&n) == k))
            .count();
        if same >= 2 {
            return Some(SeriesInfo {
                name,
                index: Some(index),
                source: "filename",
            });
        }
    }
    let folder = folder?;
    if siblings.len() >= 2 && siblings.iter().all(|s| leading_number(s).is_some()) {
        return Some(SeriesInfo {
            name: folder.to_owned(),
            index: leading_number(file_name),
            source: "folder",
        });
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    fn g(
        file: &str,
        siblings: &[&str],
        folder: Option<&str>,
    ) -> Option<(String, Option<f64>, &'static str)> {
        guess(file, siblings, folder).map(|s| (s.name, s.index, s.source))
    }

    #[test]
    fn numbered_files_with_a_shared_name() {
        let files = [
            "Saga 01 (2012) (Digital).cbz",
            "Saga 02.cbz",
            "Batman v3 #1.cbz",
            "Batman v3 #2.cbz",
        ];
        assert_eq!(
            g(files[0], &files, None),
            Some(("Saga".into(), Some(1.0), "filename"))
        );
        assert_eq!(
            g(files[3], &files, Some("Comics")),
            Some(("Batman v3".into(), Some(2.0), "filename"))
        );
    }

    #[test]
    fn one_numbered_file_is_not_a_series() {
        assert_eq!(
            g(
                "Catch 22.epub",
                &["Catch 22.epub", "Dune.epub"],
                Some("Novels")
            ),
            None
        );
        assert_eq!(
            g(
                "1984.epub",
                &["1984.epub", "Animal Farm.epub"],
                Some("Orwell")
            ),
            None
        );
    }

    #[test]
    fn folder_of_numbered_books() {
        let files = [
            "01 The Eye of the World.epub",
            "02 - The Great Hunt.epub",
            "3. The Dragon Reborn.epub",
        ];
        assert_eq!(
            g(files[1], &files, Some("Wheel of Time")),
            Some(("Wheel of Time".into(), Some(2.0), "folder"))
        );
        // The same files directly in a watched folder: no folder name to use.
        assert_eq!(g(files[1], &files, None), None);
        // One unnumbered book breaks the pattern.
        let mixed = ["01 A.epub", "02 B.epub", "Notes.epub"];
        assert_eq!(g(mixed[0], &mixed, Some("X")), None);
    }

    #[test]
    fn number_shapes() {
        assert_eq!(
            trailing_number("Name - Vol. 3.epub"),
            Some(("Name".into(), 3.0))
        );
        assert_eq!(trailing_number("Name_#4.5.cbz"), Some(("Name".into(), 4.5)));
        assert_eq!(trailing_number("Report 2026.pdf"), None);
        assert_eq!(leading_number("1984.epub"), None);
        assert_eq!(leading_number("007) Title.epub"), Some(7.0));
    }
}
