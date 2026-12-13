# Share my library: design note

Step 6 of "Requested 2026-12-12" in `docs/PENDING.md`. Status: approved by the user 2026-12-14; built in 0.4.21 with the changes under "Built differently".

## Goal

Windows Readmax serves folders the user picks as an OPDS 1 feed on the home network. The phone opens it in Online library (`src/catalog/`) like any catalog and downloads books from it.

Non-goals: reading progress sync (M5 covers it), access from outside the home network, uploads from the phone, sharing from Android.

Success: on the emulator, the release-config APK pairs with this PC, lists a shared folder, and downloads a book; an unpaired client gets 401.

## How the phone reaches the server

The release APK sets `usesCleartextTraffic=false` (`src-tauri/gen/android/app/build.gradle.kts`). Android's network security config matches domain names only. It cannot say "cleartext for 192.168.x.x" (verified: the `<domain>` element takes host names, no CIDR; Android docs).

| Option                                                                                  | Works in release                                                         | Traffic private on shared Wi-Fi                   | Effort                                                          | Risk                                                 |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------- | --------------------------------------------------------------- | ---------------------------------------------------- |
| A. Turn cleartext on, Kotlin refuses `http://` unless the host is a private IP          | yes (assumed)                                                            | no: anyone on the Wi-Fi reads books and the token | small                                                           | weakens a global setting other code relies on        |
| B. Self-signed cert made on first share, its SHA-256 pinned at pairing (in the QR code) | yes (assumed: custom TrustManager in Kotlin, rustls verifier on Windows) | yes                                               | medium: `rcgen` + `rustls` server, pin check in Kotlin and Rust | lost pin means re-pair; that is the intended failure |
| C. Certificate from a public CA via a DNS name (e.g. sslip.io-style)                    | yes                                                                      | yes                                               | large: needs a domain and renewal                               | depends on an outside service; breaks offline        |
| D. Simplest: user-installed CA on the phone                                             | only with `user` trust anchors in config                                 | yes                                               | small for us, hard for the user                                 | teaches users to install CAs                         |

**Pick: B.** It keeps release cleartext off and encrypts on cafe or shared-house Wi-Fi. Runner-up: A. What would change it: if Android's WebView-free Kotlin client cannot pin cleanly, fall back to A with the private-IP check.

## Built differently

- The QR code is not built yet. The app has no camera scanner or deep link, and the emulator cannot scan this PC's screen, so it could not be checked. Pairing is by address and code only; QR is the next PENDING item.
- When the QR comes, it carries the 6-digit code and the full pin, not a token: both ways then go through `/pair`, so there is one flow to test.
- Pairing trusts the first certificate it sees. To cover that, the PC and the phone both show the first 16 hex digits of the fingerprint to compare.
- Tokens and shared folders live in the `settings` table as JSON (token SHA-256 hashes only), so the feature needs no schema migration.

## Pairing and finding the PC

- Settings > Share my library on Windows: off by default. Turning it on asks for folders, then shows a QR code and a 6-digit code.
- QR holds `readmax://share?h=<ip>:<port>&fp=<sha256>&t=<token>`. The phone scans it (camera) or the user types `<ip>:<port>` and the 6-digit code.
- Typed path: the phone sends the code once to `/pair`; the server returns the long token and the phone pins the cert it saw (trust on first use, guarded by the code). The code expires after 5 minutes and after 5 wrong tries.
- Every feed and book request carries `Authorization: Bearer <token>`. Tokens live in SQLite; "Forget devices" deletes them.
- mDNS: not in this step. It saves typing an address but adds a dependency and a multicast permission on Android (`CHANGE_WIFI_MULTICAST_STATE`). Listed as a suggestion in PENDING.

## Windows Firewall

The first `bind` on `0.0.0.0` makes Windows show its "allow access" prompt for `readmax.exe` (assumed, standard behaviour for unsigned apps listening on a port). Readmax binds only while sharing is on, so the prompt appears the first time the user turns it on, not at install. The share screen says: "Windows will ask to allow Readmax on private networks. Allow it, or the phone can't connect." We never edit firewall rules ourselves. If the user chose "Public network", the phone times out; the screen shows that hint after 10 seconds without a connection.

Port: fixed 41751, falling back to a free port if taken; the QR always carries the real one.

## Server shape (Rust)

- `src-tauri/src/share/`: `feed.rs` (folder -> OPDS XML, pure, unit-tested), `pair.rs` (codes, tokens, expiry, tries), `server.rs` (hyper/axum on rustls, routes `/opds`, `/opds/<folder>`, `/book/<id>`, `/pair`), `cert.rs`.
- Serves only book files the library already knows inside the picked folders. Paths come from the database by id, never from the URL, so `../` cannot escape.
- Stops when the setting is turned off or the app quits.

## Risks

- Kotlin pinning code is new; test it on the emulator against this PC early (milestone 3).
- Emulator reaches the host at `10.0.2.2`, not the LAN IP; the test uses that.

## Milestones

1. `feed.rs` and `pair.rs` with tests.
2. TLS server with token check; Rust integration test with a pinned client.
3. Kotlin pinned fetch; emulator downloads a book from this PC.
4. Share screen (folders, QR, code), phone pairing screen.
5. SECURITY.md entry, CI, release.
