//! Which Readmax this is: the one people install, or a test build. A test
//! build shares nothing with the installed app: not its data folder, its
//! Google sign-in or its books folder.

/// The app id people install. Any other is a test build.
pub const RELEASE_ID: &str = "com.readmax.app";

pub fn is_test_build(debug: bool, identifier: &str) -> bool {
    debug || identifier != RELEASE_ID
}

/// The identifier this build runs under. The data folder, the page's
/// storage, the single-instance lock and the sign-in entry all follow it.
#[cfg(desktop)]
pub fn running_id(debug: bool, identifier: &str) -> String {
    if debug && identifier.eq_ignore_ascii_case(RELEASE_ID) {
        format!("{identifier}.debug")
    } else {
        identifier.to_string()
    }
}

/// The folder made in Documents for new books. Documents is one place for
/// every build, so a test build puts its identifier in the name.
#[cfg(desktop)]
pub fn books_folder_name(identifier: &str) -> String {
    if identifier == RELEASE_ID {
        "Readmax".to_string()
    } else {
        format!("Readmax ({identifier})")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_release_build_of_the_real_id_is_not_a_test_build() {
        assert!(!is_test_build(false, RELEASE_ID));
        assert!(is_test_build(true, RELEASE_ID));
        assert!(is_test_build(false, "com.readmax.check"));
    }

    #[cfg(desktop)]
    #[test]
    fn the_installed_app_keeps_its_identifier_and_folder() {
        assert_eq!(running_id(false, RELEASE_ID), "com.readmax.app");
        assert_eq!(books_folder_name("com.readmax.app"), "Readmax");
    }

    #[cfg(desktop)]
    #[test]
    fn a_debug_build_never_runs_under_the_real_identifier() {
        assert_eq!(running_id(true, RELEASE_ID), "com.readmax.app.debug");
        // Credential Manager and Windows folders ignore case.
        assert_eq!(running_id(true, "Com.Readmax.App"), "Com.Readmax.App.debug");
    }

    #[cfg(desktop)]
    #[test]
    fn a_test_identifier_is_kept_as_given() {
        assert_eq!(running_id(true, "com.readmax.check"), "com.readmax.check");
        assert_eq!(running_id(false, "com.readmax.check"), "com.readmax.check");
    }

    #[cfg(desktop)]
    #[test]
    fn a_test_build_has_its_own_books_folder() {
        assert_eq!(
            books_folder_name("com.readmax.check"),
            "Readmax (com.readmax.check)"
        );
    }
}
