//! The Internet tab: sites the user saved, shown in a web view inside
//! Readmax, whose book downloads go straight into a library folder
//! (design: docs/superpowers/specs/2026-12-13-website-sources-design.md).
//! Windows uses a Tauri child web view; Android a WebView from the library
//! plugin, since Tauri keeps one web view per Android activity.

pub mod commands;
#[cfg(desktop)]
mod desktop;
mod name;

use serde::{Deserialize, Serialize};

#[cfg(desktop)]
pub use desktop::Internet;

/// The web view's place in the window, in CSS pixels, as the page measures
/// the space under its bar.
#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub struct Bounds {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

/// Android: a download the site started, as the WebView reported it.
#[cfg_attr(desktop, allow(dead_code))]
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteDownload {
    pub url: String,
    pub mime: Option<String>,
    pub disposition: Option<String>,
    pub user_agent: Option<String>,
    pub folder_id: i64,
}
