//! The Google account behind sync. Windows signs in here (desktop.rs);
//! Android signs in through Google Play services in the library plugin, and
//! these commands say so there. The page calls Drive itself with fetch.

#[cfg(desktop)]
mod desktop;
#[cfg(desktop)]
mod google;
#[cfg(desktop)]
mod loopback;
#[cfg(desktop)]
mod pkce;
#[cfg(desktop)]
mod token_store;

pub mod commands;

#[cfg(desktop)]
pub use desktop::Account;
