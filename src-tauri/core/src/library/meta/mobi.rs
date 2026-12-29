//! Kindle books: MOBI, AZW and AZW3 (KF8). All are Palm database files.
//! Record 0 holds the MOBI header and the EXTH metadata block (author,
//! title, cover); the cover is an image record counted from the first image
//! record. Only those records are read, never the text, so a DRM-locked book
//! still gets its title and cover.

use super::zipfile::IMAGE_LIMIT;
use super::{BookMeta, MetaError, clean};
use std::io::{BufReader, Read, Seek, SeekFrom};
use std::path::Path;

/// Record 0 is a few kilobytes; a larger one is not a real header.
const HEADER_LIMIT: u64 = 1024 * 1024;
const NO_INDEX: u32 = u32::MAX;

pub fn read(path: &Path) -> Result<BookMeta, MetaError> {
    let file = crate::library::source::open_path(path)?;
    parse(&mut BufReader::new(file))
}

pub fn parse<R: Read + Seek>(r: &mut R) -> Result<BookMeta, MetaError> {
    let palm = Palm::open(r)?;
    let rec0 = palm.record(r, 0, HEADER_LIMIT)?;
    if rec0.get(16..20) != Some(b"MOBI") {
        // A plain PalmDOC book: the database name is all there is.
        return Ok(BookMeta {
            title: clean(&String::from_utf8_lossy(&palm.name)),
            ..Default::default()
        });
    }
    let header = MobiHeader::parse(&rec0)?;
    let mut meta = BookMeta {
        title: header.full_name(&rec0),
        ..Default::default()
    };
    let mut cover_offset = None;
    for (kind, data) in header.exth(&rec0) {
        match kind {
            100 => meta.authors.extend(clean(&header.text(data))),
            503 => meta.title = clean(&header.text(data)).or(meta.title),
            201 => cover_offset = be32(data, 0),
            202 if cover_offset.is_none() => cover_offset = be32(data, 0),
            _ => {}
        }
    }
    if let (Some(offset), true) = (cover_offset, header.first_image != NO_INDEX) {
        let index = header.first_image as usize + offset as usize;
        meta.cover = palm.record(r, index, IMAGE_LIMIT).ok();
    }
    Ok(meta)
}

/// The Palm database: its name and where each record starts.
struct Palm {
    name: Vec<u8>,
    offsets: Vec<u64>,
    len: u64,
}

impl Palm {
    fn open<R: Read + Seek>(r: &mut R) -> Result<Palm, MetaError> {
        let mut head = [0u8; 78];
        r.read_exact(&mut head)
            .map_err(|_| invalid("too short for a Kindle book"))?;
        if !matches!(&head[60..68], b"BOOKMOBI" | b"TEXtREAd") {
            return Err(invalid("not a Mobipocket book"));
        }
        let count = usize::from(u16::from_be_bytes([head[76], head[77]]));
        let mut list = vec![0u8; count * 8];
        r.read_exact(&mut list)
            .map_err(|_| invalid("its record list is cut short"))?;
        let offsets = list
            .as_chunks::<8>()
            .0
            .iter()
            .map(|c| u64::from(u32::from_be_bytes([c[0], c[1], c[2], c[3]])))
            .collect();
        let name_end = head[..32].iter().position(|&b| b == 0).unwrap_or(32);
        Ok(Palm {
            name: head[..name_end].to_vec(),
            offsets,
            len: r.seek(SeekFrom::End(0))?,
        })
    }

    fn record<R: Read + Seek>(
        &self,
        r: &mut R,
        i: usize,
        limit: u64,
    ) -> Result<Vec<u8>, MetaError> {
        let start = *self
            .offsets
            .get(i)
            .ok_or_else(|| invalid(&format!("no record {i}")))?;
        let end = self.offsets.get(i + 1).copied().unwrap_or(self.len);
        if end < start || end > self.len {
            return Err(invalid(&format!("record {i} is out of the file")));
        }
        if end - start > limit {
            return Err(invalid(&format!("record {i} is over {limit} bytes")));
        }
        r.seek(SeekFrom::Start(start))?;
        let mut bytes = vec![0u8; (end - start) as usize];
        r.read_exact(&mut bytes)?;
        Ok(bytes)
    }
}

/// The fields of the MOBI header that metadata needs. Offsets count from
/// the start of record 0, where a 16-byte PalmDOC header comes first.
struct MobiHeader {
    length: usize,
    encoding: u32,
    first_image: u32,
    has_exth: bool,
}

impl MobiHeader {
    fn parse(rec0: &[u8]) -> Result<MobiHeader, MetaError> {
        let field = |at| be32(rec0, at).ok_or_else(|| invalid("its MOBI header is cut short"));
        Ok(MobiHeader {
            length: field(20)? as usize,
            encoding: field(28)?,
            first_image: be32(rec0, 108).unwrap_or(NO_INDEX),
            has_exth: be32(rec0, 128).is_some_and(|flags| flags & 0x40 != 0),
        })
    }

    fn text(&self, bytes: &[u8]) -> String {
        if self.encoding == 1252 {
            encoding_rs::WINDOWS_1252.decode(bytes).0.into_owned()
        } else {
            String::from_utf8_lossy(bytes).into_owned()
        }
    }

    fn full_name(&self, rec0: &[u8]) -> Option<String> {
        let at = be32(rec0, 84)? as usize;
        let len = be32(rec0, 88)? as usize;
        clean(&self.text(rec0.get(at..at.checked_add(len)?)?))
    }

    /// The EXTH records as (type, data). A malformed block ends the list.
    fn exth<'a>(&self, rec0: &'a [u8]) -> Vec<(u32, &'a [u8])> {
        let mut out = Vec::new();
        let start = 16 + self.length;
        if !self.has_exth || rec0.get(start..start + 4) != Some(b"EXTH") {
            return out;
        }
        let count = be32(rec0, start + 8).unwrap_or(0);
        let mut at = start + 12;
        for _ in 0..count {
            let (Some(kind), Some(len)) = (be32(rec0, at), be32(rec0, at + 4)) else {
                break;
            };
            let len = len as usize;
            let Some(data) = rec0.get(at + 8..at + len.max(8)) else {
                break;
            };
            out.push((kind, data));
            at += len.max(8);
        }
        out
    }
}

fn be32(b: &[u8], at: usize) -> Option<u32> {
    Some(u32::from_be_bytes(b.get(at..at + 4)?.try_into().ok()?))
}

fn invalid(why: &str) -> MetaError {
    MetaError::Invalid(why.to_string())
}

/// Builds small Kindle files for tests: one text record, then images.
#[cfg(any(test, feature = "testing"))]
pub mod testing {
    pub struct Book<'a> {
        pub title: &'a str,
        pub authors: &'a [&'a str],
        pub cover: Option<&'a [u8]>,
        /// 0 for none, 2 for Kindle DRM.
        pub encryption: u16,
    }

    pub fn build(book: &Book) -> Vec<u8> {
        let text = b"<html><body><p>Hello from a test book.</p></body></html>".to_vec();
        let mut records = vec![record0(book, text.len()), text];
        if let Some(cover) = book.cover {
            records.push(cover.to_vec());
        }
        palm(&records)
    }

    fn record0(book: &Book, text_len: usize) -> Vec<u8> {
        const MOBI_LEN: usize = 232;
        let mut exth = Vec::new();
        let mut count = 0u32;
        let mut add = |kind: u32, data: &[u8]| {
            exth.extend((kind).to_be_bytes());
            exth.extend((data.len() as u32 + 8).to_be_bytes());
            exth.extend(data);
            count += 1;
        };
        for a in book.authors {
            add(100, a.as_bytes());
        }
        if book.cover.is_some() {
            add(201, &0u32.to_be_bytes());
        }
        let mut block = b"EXTH".to_vec();
        block.extend((exth.len() as u32 + 12).to_be_bytes());
        block.extend(count.to_be_bytes());
        block.extend(exth);
        while !block.len().is_multiple_of(4) {
            block.push(0);
        }

        let mut r = vec![0u8; 16 + MOBI_LEN];
        r[0..2].copy_from_slice(&1u16.to_be_bytes()); // no compression
        r[4..8].copy_from_slice(&(text_len as u32).to_be_bytes());
        r[8..10].copy_from_slice(&1u16.to_be_bytes());
        r[10..12].copy_from_slice(&4096u16.to_be_bytes());
        r[12..14].copy_from_slice(&book.encryption.to_be_bytes());
        r[16..20].copy_from_slice(b"MOBI");
        r[20..24].copy_from_slice(&(MOBI_LEN as u32).to_be_bytes());
        r[24..28].copy_from_slice(&2u32.to_be_bytes());
        r[28..32].copy_from_slice(&65001u32.to_be_bytes());
        r[36..40].copy_from_slice(&6u32.to_be_bytes());
        let name_at = r.len() + block.len();
        r[84..88].copy_from_slice(&(name_at as u32).to_be_bytes());
        r[88..92].copy_from_slice(&(book.title.len() as u32).to_be_bytes());
        let first_image: u32 = if book.cover.is_some() { 2 } else { u32::MAX };
        r[108..112].copy_from_slice(&first_image.to_be_bytes());
        r[128..132].copy_from_slice(&0x40u32.to_be_bytes());
        r.extend(block);
        r.extend(book.title.as_bytes());
        r.extend([0, 0]);
        r
    }

    fn palm(records: &[Vec<u8>]) -> Vec<u8> {
        let mut out = vec![0u8; 78];
        out[..4].copy_from_slice(b"Test");
        out[60..68].copy_from_slice(b"BOOKMOBI");
        out[76..78].copy_from_slice(&(records.len() as u16).to_be_bytes());
        let mut at = 78 + records.len() * 8 + 2;
        for (i, rec) in records.iter().enumerate() {
            out.extend((at as u32).to_be_bytes());
            out.extend(((i as u32) * 2).to_be_bytes());
            at += rec.len();
        }
        out.extend([0, 0]);
        for rec in records {
            out.extend(rec);
        }
        out
    }
}

#[cfg(test)]
mod tests {
    use super::testing::{Book, build};
    use super::*;

    fn book<'a>(cover: Option<&'a [u8]>, encryption: u16) -> Book<'a> {
        Book {
            title: "Alice\u{2019}s Adventures",
            authors: &["Lewis Carroll", "John Tenniel"],
            cover,
            encryption,
        }
    }

    #[test]
    fn reads_title_authors_and_cover_from_exth() {
        let png = super::super::testing_png();
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("alice.mobi");
        std::fs::write(&path, build(&book(Some(&png), 0))).unwrap();
        let m = read(&path).unwrap();
        assert_eq!(m.title.as_deref(), Some("Alice\u{2019}s Adventures"));
        assert_eq!(m.authors, ["Lewis Carroll", "John Tenniel"]);
        assert_eq!(m.cover, Some(png));
    }

    #[test]
    fn no_cover_record_means_no_cover() {
        let bytes = build(&book(None, 0));
        let m = parse(&mut std::io::Cursor::new(bytes)).unwrap();
        assert!(m.cover.is_none());
        assert_eq!(m.authors.len(), 2);
    }

    #[test]
    fn a_locked_book_still_has_its_title() {
        let bytes = build(&book(None, 2));
        let m = parse(&mut std::io::Cursor::new(bytes)).unwrap();
        assert_eq!(m.title.as_deref(), Some("Alice\u{2019}s Adventures"));
    }

    #[test]
    fn refuses_other_files() {
        let err = parse(&mut std::io::Cursor::new(vec![0u8; 200])).unwrap_err();
        assert!(err.to_string().contains("not a Mobipocket book"), "{err}");
        assert!(parse(&mut std::io::Cursor::new(b"short".to_vec())).is_err());
    }
}
