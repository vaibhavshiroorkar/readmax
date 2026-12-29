//! Capped reads from zip archives (EPUB, CBZ).

use super::MetaError;
use std::fs::File;
use std::io::{BufReader, Read};
use std::path::Path;
use zip::ZipArchive;

pub type Archive = ZipArchive<BufReader<File>>;

/// XML documents (container, OPF, ComicInfo) larger than this are refused.
pub const XML_LIMIT: u64 = 4 * 1024 * 1024;
/// Cover images larger than this are skipped.
pub const IMAGE_LIMIT: u64 = 32 * 1024 * 1024;

pub fn open(path: &Path) -> Result<Archive, MetaError> {
    Ok(ZipArchive::new(BufReader::new(
        crate::library::source::open_path(path)?,
    ))?)
}

/// Reads an entry, refusing it when it claims or turns out to be larger than
/// `limit` (a zip bomb can lie about its size, so the read is capped too).
pub fn read_entry(zip: &mut Archive, name: &str, limit: u64) -> Result<Vec<u8>, MetaError> {
    let entry = zip.by_name(name)?;
    if entry.size() > limit {
        return Err(MetaError::Invalid(format!("{name} is over {limit} bytes")));
    }
    let mut bytes = Vec::new();
    entry.take(limit + 1).read_to_end(&mut bytes)?;
    if bytes.len() as u64 > limit {
        return Err(MetaError::Invalid(format!("{name} is over {limit} bytes")));
    }
    Ok(bytes)
}

pub fn read_text(zip: &mut Archive, name: &str) -> Result<String, MetaError> {
    let bytes = read_entry(zip, name, XML_LIMIT)?;
    String::from_utf8(bytes).map_err(|_| MetaError::Invalid(format!("{name} is not UTF-8")))
}

pub fn is_image(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    [".jpg", ".jpeg", ".png", ".webp", ".gif"]
        .iter()
        .any(|ext| lower.ends_with(ext))
}

/// Compares names so that "page 2" sorts before "page 10".
pub fn natural_cmp(a: &str, b: &str) -> std::cmp::Ordering {
    let (mut a, mut b) = (a.as_bytes(), b.as_bytes());
    loop {
        match (a.first(), b.first()) {
            (None, None) => return std::cmp::Ordering::Equal,
            (None, _) => return std::cmp::Ordering::Less,
            (_, None) => return std::cmp::Ordering::Greater,
            (Some(x), Some(y)) if x.is_ascii_digit() && y.is_ascii_digit() => {
                let na = a.iter().take_while(|c| c.is_ascii_digit()).count();
                let nb = b.iter().take_while(|c| c.is_ascii_digit()).count();
                let (da, db) = (trim_zeros(&a[..na]), trim_zeros(&b[..nb]));
                let ord = da.len().cmp(&db.len()).then_with(|| da.cmp(db));
                if ord.is_ne() {
                    return ord;
                }
                a = &a[na..];
                b = &b[nb..];
            }
            (Some(x), Some(y)) => {
                let ord = x.to_ascii_lowercase().cmp(&y.to_ascii_lowercase());
                if ord.is_ne() {
                    return ord;
                }
                a = &a[1..];
                b = &b[1..];
            }
        }
    }
}

fn trim_zeros(d: &[u8]) -> &[u8] {
    let n = d.iter().take_while(|&&c| c == b'0').count();
    &d[n.min(d.len().saturating_sub(1))..]
}

#[cfg(any(test, feature = "testing"))]
pub mod testing {
    //! Builds small archives for tests.
    use std::io::Write;
    use std::path::Path;
    use zip::write::SimpleFileOptions;

    pub fn write_zip(path: &Path, entries: &[(&str, &[u8])]) {
        let mut z = zip::ZipWriter::new(std::fs::File::create(path).unwrap());
        for (name, bytes) in entries {
            z.start_file(*name, SimpleFileOptions::default()).unwrap();
            z.write_all(bytes).unwrap();
        }
        z.finish().unwrap();
    }

    /// A 2x3 red PNG.
    pub fn png() -> Vec<u8> {
        let img = image::RgbImage::from_pixel(2, 3, image::Rgb([200, 0, 0]));
        let mut out = std::io::Cursor::new(Vec::new());
        img.write_to(&mut out, image::ImageFormat::Png).unwrap();
        out.into_inner()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cmp::Ordering::*;

    #[test]
    fn natural_order() {
        assert_eq!(natural_cmp("page 2.jpg", "page 10.jpg"), Less);
        assert_eq!(natural_cmp("002.jpg", "10.jpg"), Less);
        assert_eq!(natural_cmp("A.jpg", "a.jpg"), Equal);
        assert_eq!(natural_cmp("x", "x1"), Less);
    }

    #[test]
    fn refuses_entries_over_the_limit() {
        let dir = tempfile::tempdir().unwrap();
        let p = dir.path().join("t.zip");
        testing::write_zip(&p, &[("big.xml", &[b'a'; 100])]);
        let mut z = open(&p).unwrap();
        assert!(read_entry(&mut z, "big.xml", 99).is_err());
        assert_eq!(read_entry(&mut z, "big.xml", 100).unwrap().len(), 100);
    }
}
