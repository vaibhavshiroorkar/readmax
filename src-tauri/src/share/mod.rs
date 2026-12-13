//! Share my library: Windows serves picked folders to the phone as an
//! OPDS 1 feed over TLS on the home network; the phone pairs with a code.
//! See docs/superpowers/specs/2026-12-14-share-my-library-design.md.

#[cfg(desktop)]
pub mod cert;
pub mod commands;
#[cfg(desktop)]
pub mod feed;
#[cfg(desktop)]
mod library;
#[cfg(desktop)]
pub mod pair;
#[cfg(desktop)]
pub mod server;
