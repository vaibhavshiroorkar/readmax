//! Turning the word on the page into the forms WordNet lists it under.
//! "studies" -> "study", "running" -> "run", "darker" -> "dark". These are
//! WordNet's own suffix rules ("morphy"); irregular forms such as "ran" come
//! from the dictionary's form table instead.

/// Cleans up a selection: curly apostrophes, punctuation at the ends, a
/// possessive "'s", runs of spaces. None when nothing word-like is left, or
/// when it is too long to be a dictionary entry.
pub fn normalize(text: &str) -> Option<String> {
    let text = text.replace(['\u{2019}', '\u{2018}'], "'");
    let words: Vec<&str> = text.split_whitespace().collect();
    if words.is_empty() || words.len() > 4 {
        return None;
    }
    let joined = words.join(" ");
    let trimmed = joined.trim_matches(|c: char| !c.is_alphanumeric());
    let word = trimmed.strip_suffix("'s").unwrap_or(trimmed);
    if word.is_empty() || word.chars().count() > 60 || !word.chars().any(char::is_alphabetic) {
        return None;
    }
    Some(word.to_string())
}

const NOUN: &[(&str, &str)] = &[
    ("s", ""),
    ("ses", "s"),
    ("xes", "x"),
    ("zes", "z"),
    ("ches", "ch"),
    ("shes", "sh"),
    ("men", "man"),
    ("ies", "y"),
];
const VERB: &[(&str, &str)] = &[
    ("s", ""),
    ("ies", "y"),
    ("es", "e"),
    ("es", ""),
    ("ed", "e"),
    ("ed", ""),
    ("ing", "e"),
    ("ing", ""),
];
const ADJECTIVE: &[(&str, &str)] = &[("er", ""), ("est", ""), ("er", "e"), ("est", "e")];

/// Base forms to try, the word itself first, without repeats.
pub fn candidates(word: &str) -> Vec<String> {
    let lower = word.to_lowercase();
    let mut out = vec![word.to_string()];
    let mut push = |s: String| {
        if s.chars().count() > 1 && !out.contains(&s) {
            out.push(s);
        }
    };
    push(lower.clone());
    for rules in [NOUN, VERB, ADJECTIVE] {
        for (suffix, ending) in rules {
            if let Some(stem) = lower.strip_suffix(suffix) {
                push(format!("{stem}{ending}"));
                // "running" -> "runn" -> "run", "bigger" -> "bigg" -> "big".
                if ending.is_empty() && doubled(stem) {
                    push(stem[..stem.len() - 1].to_string());
                }
            }
        }
    }
    out
}

fn doubled(stem: &str) -> bool {
    let b = stem.as_bytes();
    b.len() >= 3 && b[b.len() - 1] == b[b.len() - 2] && !b"aeiou".contains(&b[b.len() - 1])
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cleans_a_selection() {
        assert_eq!(
            normalize("  \u{201c}Darcy\u{2019}s,\u{201d} ").as_deref(),
            Some("Darcy")
        );
        assert_eq!(normalize("ice  cream.").as_deref(), Some("ice cream"));
        assert_eq!(normalize("don\u{2019}t").as_deref(), Some("don't"));
        assert_eq!(normalize("1984"), None);
        assert_eq!(normalize("..."), None);
        assert_eq!(normalize("one two three four five"), None);
    }

    #[test]
    fn finds_base_forms() {
        let has = |word: &str, base: &str| candidates(word).iter().any(|c| c == base);
        assert!(has("studies", "study"));
        assert!(has("running", "run"));
        assert!(has("hoping", "hope"));
        assert!(has("boxes", "box"));
        assert!(has("darker", "dark"));
        assert!(has("bigger", "big"));
        assert!(has("women", "woman"));
        assert!(has("Walked", "walk"));
        assert_eq!(candidates("tree")[0], "tree");
    }

    #[test]
    fn keeps_real_double_letters() {
        // "add" is not "ad" + d: the full stem is tried first and kept.
        assert!(candidates("added").iter().any(|c| c == "add"));
    }
}
