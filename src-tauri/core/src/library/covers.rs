//! JPEG thumbnails for generated and custom covers. Tauri exposes only the
//! generated cover cache and the custom cover folder to the page.

use image::{ImageReader, Limits, codecs::jpeg::JpegEncoder};
use std::io::Cursor;
use std::path::{Path, PathBuf};

/// Thumbnail width in pixels: sharp on a 2x screen at the grid's card size.
pub const WIDTH: u32 = 360;
const MAX_SIDE: u32 = 12_000;
const MAX_ALLOC: u64 = 256 * 1024 * 1024;

/// Only our own hex content hashes name cover files, so a hash from the page
/// can never point outside the covers folder.
pub fn is_valid_hash(hash: &str) -> bool {
    hash.len() == 32 && hash.bytes().all(|b| b.is_ascii_hexdigit())
}

pub fn path(dir: &Path, hash: &str) -> PathBuf {
    dir.join(format!("{hash}.jpg"))
}

/// Decodes an image (any common format), scales it to WIDTH and encodes JPEG.
/// Decoding is capped, since cover bytes come from untrusted books.
pub fn thumbnail(bytes: &[u8]) -> Result<Vec<u8>, image::ImageError> {
    let mut reader = ImageReader::new(Cursor::new(bytes)).with_guessed_format()?;
    let mut limits = Limits::default();
    limits.max_image_width = Some(MAX_SIDE);
    limits.max_image_height = Some(MAX_SIDE);
    limits.max_alloc = Some(MAX_ALLOC);
    reader.limits(limits);
    let img = reader.decode()?;
    let small = if img.width() > WIDTH {
        img.thumbnail(WIDTH, WIDTH * 3)
    } else {
        img
    };
    let mut out = Vec::new();
    small
        .to_rgb8()
        .write_with_encoder(JpegEncoder::new_with_quality(&mut out, 82))?;
    Ok(out)
}

/// Where cover images are kept, each under a key: a book's hash, or its hash
/// and a version for a custom cover.
pub trait CoverFiles {
    /// Writes atomically: a half-written file never shows as a cover.
    fn save(&self, key: &str, jpeg: &[u8]) -> std::io::Result<()>;
    /// Deletes a cover. One that is not there is fine, and a failure costs
    /// only disk space, so it is logged.
    fn remove(&self, key: &str);
}

/// Covers as files in a folder.
pub struct CoverDir<'a>(pub &'a Path);

impl CoverFiles for CoverDir<'_> {
    fn save(&self, key: &str, jpeg: &[u8]) -> std::io::Result<()> {
        std::fs::create_dir_all(self.0)?;
        let tmp = self.0.join(format!("{key}.tmp"));
        std::fs::write(&tmp, jpeg)?;
        std::fs::rename(&tmp, path(self.0, key))
    }

    fn remove(&self, key: &str) {
        if let Err(error) = std::fs::remove_file(path(self.0, key))
            && error.kind() != std::io::ErrorKind::NotFound
        {
            log::warn!("Could not remove cover {key}: {error}");
        }
    }
}

/// Deletes the cached covers of books the store pruned. Call it with the
/// store still locked, so that a new import of the same book cannot save its
/// cover in between.
pub fn remove_pruned(covers: &dyn CoverFiles, hashes: &[String]) {
    for hash in hashes.iter().filter(|h| is_valid_hash(h)) {
        covers.remove(hash);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn scales_wide_images_down_and_keeps_small_ones() {
        let big = image::RgbImage::from_pixel(1200, 1800, image::Rgb([10, 20, 30]));
        let mut png = Cursor::new(Vec::new());
        big.write_to(&mut png, image::ImageFormat::Png).unwrap();
        let jpeg = thumbnail(png.get_ref()).unwrap();
        let out = image::load_from_memory(&jpeg).unwrap();
        assert_eq!((out.width(), out.height()), (WIDTH, 540));

        let tiny = crate::library::meta::testing_png();
        let out = image::load_from_memory(&thumbnail(&tiny).unwrap()).unwrap();
        assert_eq!((out.width(), out.height()), (2, 3));
    }

    #[test]
    fn garbage_is_an_error_not_a_panic() {
        assert!(thumbnail(b"not an image").is_err());
    }

    #[test]
    fn only_hex_hashes_name_files() {
        assert!(is_valid_hash("d43e595bc343230278262018d2f198cf"));
        assert!(!is_valid_hash("../../etc/passwd0000000000000000"));
        assert!(!is_valid_hash("abc"));
    }
}
