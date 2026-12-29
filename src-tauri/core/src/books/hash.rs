//! Book identity: a partial MD5 of the file content, in the scheme KOReader uses.
//!
//! It reads 1 KiB at offsets 0, 1 KiB, 4 KiB, 16 KiB and so on up to 1 GiB, so a
//! 500 MB PDF costs about 12 KiB of reads. The id survives renames and moves. Using
//! KOReader's scheme keeps the door open to KOSync progress sync later.

use md5::{Digest, Md5};
use std::io::{self, Read, Seek, SeekFrom};
use std::path::Path;

const SAMPLE_SIZE: u64 = 1024;

/// Sample offsets: 0, then 1024 << 0, 1024 << 2, ... 1024 << 20.
/// KOReader writes the loop as `lshift(1024, 2 * i)` for i in -1..=10; LuaJIT masks
/// the shift count, so i = -1 shifts by 30 and overflows 32 bits to offset 0.
fn sample_offsets() -> impl Iterator<Item = u64> {
    std::iter::once(0).chain((0..=10).map(|i| SAMPLE_SIZE << (2 * i)))
}

/// Lowercase hex partial MD5 of the file at `path`.
pub fn partial_md5(path: &Path) -> io::Result<String> {
    let mut file = crate::library::source::open_path(path)?;
    partial_md5_of(&mut file)
}

pub fn partial_md5_of<R: Read + Seek>(reader: &mut R) -> io::Result<String> {
    let mut hasher = Md5::new();
    let mut buf = Vec::with_capacity(SAMPLE_SIZE as usize);
    for offset in sample_offsets() {
        reader.seek(SeekFrom::Start(offset))?;
        buf.clear();
        reader.by_ref().take(SAMPLE_SIZE).read_to_end(&mut buf)?;
        if buf.is_empty() {
            break; // Past the end of the file.
        }
        hasher.update(&buf);
    }
    Ok(hasher
        .finalize()
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Cursor;

    fn md5_hex(bytes: &[u8]) -> String {
        Md5::digest(bytes)
            .iter()
            .map(|b| format!("{b:02x}"))
            .collect()
    }

    #[test]
    fn offsets_match_koreader() {
        let offsets: Vec<u64> = sample_offsets().collect();
        assert_eq!(offsets[..4], [0, 1024, 4096, 16384]);
        assert_eq!(*offsets.last().unwrap(), 1 << 30);
        assert_eq!(offsets.len(), 12);
    }

    #[test]
    fn small_file_hashes_whole_content() {
        // Under 1 KiB, only the sample at offset 0 exists, and it is the whole file.
        let data = b"a tiny book".to_vec();
        assert_eq!(
            partial_md5_of(&mut Cursor::new(data.clone())).unwrap(),
            md5_hex(&data)
        );
    }

    #[test]
    fn samples_only_the_listed_offsets() {
        let data: Vec<u8> = (0..20_000u32).map(|i| (i % 251) as u8).collect();
        let mut expected = Vec::new();
        for start in [0usize, 1024, 4096, 16384] {
            expected.extend_from_slice(&data[start..(start + 1024).min(data.len())]);
        }
        assert_eq!(
            partial_md5_of(&mut Cursor::new(data)).unwrap(),
            md5_hex(&expected)
        );
    }

    #[test]
    fn bytes_outside_samples_do_not_change_the_hash() {
        let mut a = vec![7u8; 10_000];
        let b = a.clone();
        a[3000] = 1; // After the sample at 1024..2048, before the one at 4096.
        assert_eq!(
            partial_md5_of(&mut Cursor::new(a)).unwrap(),
            partial_md5_of(&mut Cursor::new(b)).unwrap()
        );
    }
}
