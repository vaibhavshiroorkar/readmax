//! Bakes the Google "Desktop app" OAuth client into Windows builds without
//! keeping it in git. Google treats a desktop client secret as public, but
//! the maintainer chose to keep it out of the repo (DECISIONS.md, 2026-12-15).
//!
//! Order: the READMAX_GOOGLE_CLIENT_ID and READMAX_GOOGLE_CLIENT_SECRET
//! environment variables, else `~/.readmax/google-client.env` with the same
//! two `NAME=value` lines. Without either, sign-in on Windows says it is not
//! set up. READMAX_REQUIRE_GOOGLE_CLIENT=1 (the release workflow) makes a
//! missing client fail the build instead.

use std::path::PathBuf;

const ID: &str = "READMAX_GOOGLE_CLIENT_ID";
const SECRET: &str = "READMAX_GOOGLE_CLIENT_SECRET";

fn client_file() -> Option<PathBuf> {
    let home = std::env::var_os("USERPROFILE").or_else(|| std::env::var_os("HOME"))?;
    Some(
        PathBuf::from(home)
            .join(".readmax")
            .join("google-client.env"),
    )
}

fn from_file(name: &str) -> Option<String> {
    let text = std::fs::read_to_string(client_file()?).ok()?;
    text.lines().find_map(|line| {
        let (key, value) = line.split_once('=')?;
        (key.trim() == name).then(|| value.trim().to_string())
    })
}

fn google_client() {
    for name in [ID, SECRET, "READMAX_REQUIRE_GOOGLE_CLIENT"] {
        println!("cargo:rerun-if-env-changed={name}");
    }
    if let Some(file) = client_file() {
        println!("cargo:rerun-if-changed={}", file.display());
    }
    // An empty variable (an unset GitHub secret) falls back to the file.
    let var = |name| std::env::var(name).ok().filter(|v| !v.is_empty());
    let id = var(ID).or_else(|| from_file(ID));
    let secret = var(SECRET).or_else(|| from_file(SECRET));
    match (id, secret) {
        (Some(id), Some(secret)) if !id.is_empty() && !secret.is_empty() => {
            println!("cargo:rustc-env={ID}={id}");
            println!("cargo:rustc-env={SECRET}={secret}");
        }
        _ if std::env::var("READMAX_REQUIRE_GOOGLE_CLIENT").as_deref() == Ok("1") => {
            panic!("{ID} and {SECRET} are not set; see build.rs");
        }
        _ => println!(
            "cargo:warning=No Google desktop client: Windows sign-in will say it is not set up (build.rs)."
        ),
    }
}

fn main() {
    google_client();
    tauri_build::build()
}
