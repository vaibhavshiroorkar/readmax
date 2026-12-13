//! Share my library (Windows): serves picked folders to the phone as an
//! OPDS 1 feed over TLS on the home network. See
//! docs/superpowers/specs/2026-12-14-share-my-library-design.md.

pub mod feed;
pub mod pair;
pub mod cert;
pub mod server;
