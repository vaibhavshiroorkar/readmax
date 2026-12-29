//! PDF title, author and page count from the Info dictionary and page tree.
//! The cover is rendered by PDF.js in the page, not here.

use super::{BookMeta, MetaError, clean};
use std::path::Path;

/// lopdf reads the whole file into memory to find the metadata. Above this
/// size the page count is skipped: a PDF this big is assumed to be a book, not
/// a receipt.
pub const READ_LIMIT: u64 = 64 * 1024 * 1024;

pub fn read(path: &Path) -> Result<BookMeta, MetaError> {
    let file = crate::library::source::open_path(path)?;
    if file.metadata()?.len() > READ_LIMIT {
        return Ok(BookMeta::default());
    }
    let m = lopdf::Document::load_metadata_from(std::io::BufReader::new(file))?;
    Ok(BookMeta {
        title: m
            .title
            .as_deref()
            .and_then(clean)
            .filter(|t| !is_junk_title(t)),
        authors: m.author.as_deref().and_then(clean).into_iter().collect(),
        series: None,
        page_count: Some(i64::from(m.page_count)),
        cover: None,
    })
}

/// Titles that tools write by default instead of the real one.
fn is_junk_title(t: &str) -> bool {
    let lower = t.to_lowercase();
    lower == "untitled"
        || lower.starts_with("microsoft word - ")
        || [".doc", ".docx", ".pdf", ".tex", ".dvi"]
            .iter()
            .any(|ext| lower.ends_with(ext))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn junk_titles_are_dropped() {
        assert!(is_junk_title("Microsoft Word - thesis.docx"));
        assert!(is_junk_title("main.tex"));
        assert!(!is_junk_title(
            "Structure and Interpretation of Computer Programs"
        ));
    }
}
