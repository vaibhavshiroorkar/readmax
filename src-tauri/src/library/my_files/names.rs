//! File and folder names typed in My files. The rules are Windows' (the
//! strictest of the places books live: NTFS, and FAT on SD cards), applied
//! on every device so a name that works on the phone also syncs to the PC.

const BAD: &[char] = &['/', '\\', ':', '*', '?', '"', '<', '>', '|'];
const RESERVED: &[&str] = &[
    "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8",
    "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
];

/// The name to use, trimmed, or what is wrong with it, said for the user.
pub fn check(name: &str) -> Result<String, String> {
    let name = name.trim();
    if name.is_empty() || name == "." || name == ".." {
        return Err("Type a name.".into());
    }
    if let Some(c) = name.chars().find(|c| BAD.contains(c) || c.is_control()) {
        return Err(format!("A name cannot contain {c}"));
    }
    if name.ends_with('.') {
        return Err("A name cannot end with a full stop.".into());
    }
    let stem = name.split('.').next().unwrap_or(name);
    if RESERVED.iter().any(|r| r.eq_ignore_ascii_case(stem)) {
        return Err(format!("{name} is a name Windows keeps for itself."));
    }
    if name.len() > 255 {
        return Err("That name is too long.".into());
    }
    Ok(name.to_string())
}

/// The same name ignoring case: Windows and Android storage both treat
/// "Dune.epub" and "dune.EPUB" as one file.
pub fn same(a: &str, b: &str) -> bool {
    a.to_lowercase() == b.to_lowercase()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn plain_names_pass_trimmed() {
        assert_eq!(check("  Dune 1965.epub "), Ok("Dune 1965.epub".into()));
        assert_eq!(check("Sci-Fi"), Ok("Sci-Fi".into()));
    }

    #[test]
    fn bad_names_say_why() {
        assert_eq!(check(""), Err("Type a name.".into()));
        assert_eq!(check(".."), Err("Type a name.".into()));
        assert_eq!(check("a/b"), Err("A name cannot contain /".into()));
        assert_eq!(check("what?"), Err("A name cannot contain ?".into()));
        assert!(check("tab\there").is_err());
        assert!(check("Dune.").is_err());
        assert!(check("con.txt").is_err());
        assert!(check(&"x".repeat(256)).is_err());
    }

    #[test]
    fn names_match_ignoring_case() {
        assert!(same("Dune.epub", "dune.EPUB"));
        assert!(!same("Dune.epub", "Dune 2.epub"));
    }
}
