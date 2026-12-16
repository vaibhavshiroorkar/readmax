//! The parts of Drive's upload and download protocol that need no network:
//! pure, so the tests cover them. The Kotlin side (DriveTransfer.kt) follows
//! the same rules for Android.
// On Android only the download checks run here; Kotlin does the transfer.
#![cfg_attr(mobile, allow(dead_code))]

use md5::{Digest, Md5};
use std::io::{self, Read};
use std::path::Path;

/// 32 x 256 KiB: Drive wants every chunk but the last in multiples of
/// 256 KiB (manage-uploads guide).
pub const CHUNK: u64 = 32 * 256 * 1024;

pub const UPLOAD_URL: &str = "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,md5Checksum,size";
pub const FILES_URL: &str = "https://www.googleapis.com/drive/v3/files";

/// The next byte Drive wants, from a 308 reply's `Range: bytes=0-42`.
/// No header means Drive has nothing yet.
pub fn next_offset(range: Option<&str>) -> u64 {
    range
        .and_then(|r| r.strip_prefix("bytes="))
        .and_then(|r| r.split('-').nth(1))
        .and_then(|end| end.trim().parse::<u64>().ok())
        .map_or(0, |end| end + 1)
}

/// `Content-Range` for the chunk that starts at `start`.
pub fn chunk_range(start: u64, len: u64, total: u64) -> String {
    if len == 0 {
        // A status query, or an empty file.
        return format!("bytes */{total}");
    }
    format!("bytes {start}-{}/{total}", start + len - 1)
}

/// The metadata Drive files the book under: its name, the Readmax folder,
/// and the hash that finds it again whatever the user renames it to.
pub fn upload_metadata(name: &str, parent: &str, hash: &str) -> serde_json::Value {
    serde_json::json!({
        "name": name,
        "parents": [parent],
        "appProperties": { "hash": hash },
    })
}

/// Lowercase hex MD5 of a whole reader, as Drive's `md5Checksum` gives it.
pub fn md5_hex<R: Read>(mut reader: R) -> io::Result<String> {
    let mut hasher = Md5::new();
    let mut buf = vec![0u8; 256 * 1024];
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    Ok(hasher
        .finalize()
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect())
}

/// A name not yet taken in a folder: "Dune.epub", then "Dune (2).epub".
pub fn free_name(name: &str, taken: impl Fn(&str) -> bool) -> String {
    if !taken(name) {
        return name.to_string();
    }
    let (stem, ext) = match name.rfind('.') {
        Some(i) if i > 0 => (&name[..i], &name[i..]),
        _ => (name, ""),
    };
    (2..)
        .map(|n| format!("{stem} ({n}){ext}"))
        .find(|candidate| !taken(candidate))
        .expect("an unbounded range always finds a free name")
}

/// Checks a finished download before it may enter the library: the bytes
/// Drive holds (`md5`) and the book the list promised (`hash`).
pub fn verify_download(part: &Path, size: u64, md5: &str, hash: &str) -> Result<(), String> {
    let got_size = std::fs::metadata(part)
        .map_err(|e| format!("reading the download: {e}"))?
        .len();
    if got_size != size {
        return Err(format!(
            "the download has {got_size} bytes, Drive said {size}"
        ));
    }
    let file = std::fs::File::open(part).map_err(|e| format!("reading the download: {e}"))?;
    let got_md5 =
        md5_hex(io::BufReader::new(file)).map_err(|e| format!("reading the download: {e}"))?;
    if !got_md5.eq_ignore_ascii_case(md5) {
        return Err("the download does not match Drive's checksum".into());
    }
    let got_hash =
        crate::books::hash::partial_md5(part).map_err(|e| format!("reading the download: {e}"))?;
    if got_hash != hash {
        return Err(format!(
            "the download is a different book ({got_hash}, expected {hash})"
        ));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn chunks_are_whole_multiples_of_256_kib() {
        assert_eq!(CHUNK % (256 * 1024), 0);
    }

    #[test]
    fn the_range_header_gives_the_next_byte() {
        assert_eq!(next_offset(Some("bytes=0-42")), 43);
        assert_eq!(next_offset(None), 0);
        assert_eq!(next_offset(Some("junk")), 0);
    }

    #[test]
    fn content_ranges_follow_drive() {
        assert_eq!(chunk_range(0, 10, 25), "bytes 0-9/25");
        assert_eq!(chunk_range(20, 5, 25), "bytes 20-24/25");
        assert_eq!(chunk_range(25, 0, 25), "bytes */25");
    }

    #[test]
    fn a_taken_name_gets_a_number() {
        let taken = ["Dune.epub", "Dune (2).epub"];
        assert_eq!(
            free_name("Dune.epub", |n| taken.contains(&n)),
            "Dune (3).epub"
        );
        assert_eq!(free_name("Other.pdf", |n| taken.contains(&n)), "Other.pdf");
        assert_eq!(free_name("README", |n| n == "README"), "README (2)");
    }

    #[test]
    fn md5_matches_a_known_value() {
        assert_eq!(
            md5_hex(&b"hello"[..]).unwrap(),
            "5d41402abc4b2a76b9719d911017c592"
        );
    }

    #[test]
    fn metadata_carries_the_hash() {
        let m = upload_metadata("Dune.epub", "folder1", "abc");
        assert_eq!(m["parents"][0], "folder1");
        assert_eq!(m["appProperties"]["hash"], "abc");
    }

    #[test]
    fn a_download_is_checked_against_size_checksum_and_book() {
        let dir = std::env::temp_dir().join(format!("readmax-verify-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let part = dir.join("x.part");
        std::fs::write(&part, b"hello").unwrap();
        let md5 = "5d41402abc4b2a76b9719d911017c592";
        let hash = crate::books::hash::partial_md5(&part).unwrap();
        assert_eq!(verify_download(&part, 5, md5, &hash), Ok(()));
        assert!(verify_download(&part, 6, md5, &hash).is_err());
        assert!(verify_download(&part, 5, "00", &hash).is_err());
        assert!(verify_download(&part, 5, md5, "other").is_err());
        let _ = std::fs::remove_dir_all(&dir);
    }
}
