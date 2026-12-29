//! PDF title, author and page count from the Info dictionary and page tree.
//! The cover is rendered by PDF.js in the page, not here.

use super::{BookMeta, MetaError, Source, clean};
use std::io::{Seek, SeekFrom};

/// lopdf reads the whole file into memory to find the metadata. Above this
/// size the page count is skipped: a PDF this big is assumed to be a book, not
/// a receipt.
pub const READ_LIMIT: u64 = 64 * 1024 * 1024;

pub fn read(mut file: Source) -> Result<BookMeta, MetaError> {
    if file.seek(SeekFrom::End(0))? > READ_LIMIT {
        return Ok(BookMeta::default());
    }
    file.rewind()?;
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
pub mod testing {
    use std::path::Path;

    pub fn write(path: &Path, pages: usize) {
        use lopdf::{Document, Object, Stream, dictionary};
        let mut doc = Document::with_version("1.5");
        let pages_id = doc.new_object_id();
        let kids: Vec<Object> = (0..pages)
            .map(|_| {
                let content = doc.add_object(Stream::new(dictionary! {}, b"".to_vec()));
                doc.add_object(dictionary! {
                    "Type" => "Page", "Parent" => pages_id,
                    "MediaBox" => vec![0.into(), 0.into(), 100.into(), 100.into()],
                    "Contents" => content,
                })
                .into()
            })
            .collect();
        doc.objects.insert(
            pages_id,
            Object::Dictionary(dictionary! {
                "Type" => "Pages", "Kids" => kids, "Count" => pages as i64,
            }),
        );
        let catalog = doc.add_object(dictionary! { "Type" => "Catalog", "Pages" => pages_id });
        doc.trailer.set("Root", catalog);
        // Pad past the 50 KB size rule.
        doc.trailer
            .set("Pad", Object::string_literal(vec![b' '; 60 * 1024]));
        doc.save(path).unwrap();
    }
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
