# Security

ReadMax opens files it did not create (books, PDFs, comic archives) and will hold Google sign-in tokens. Both are attack paths.

## What is worth protecting

- The user's Google account access: the OAuth tokens used for sync.
- The user's files outside the folders they chose.
- The user's reading data: library, positions and highlights.

## Vulnerabilities and countermeasures

| Risk                                                                              | Label                                                                                                                                     | Countermeasure                                                                                                                          | Status                                                                                          |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Scripts inside an EPUB run in the app WebView and call Tauri commands             | Assumed (EPUB is HTML and can carry scripts)                                                                                              | Render book content in a sandboxed iframe with scripts disabled. Set a strict Content Security Policy. Keep Tauri capabilities minimal. | Open, due in M2. The CSP is `null` today, which is safe only while no book content is rendered. |
| Zip bombs or path traversal in CBZ/EPUB archives                                  | Assumed                                                                                                                                   | Unpack in Rust with size limits. Never write archive entries to disk by their own names.                                                | Open, due in M2.                                                                                |
| Malformed PDFs exploit the PDF engine                                             | Assumed                                                                                                                                   | Keep PDF.js current. Run it in the WebView sandbox, not with native privileges.                                                         | Open, due in M2.                                                                                |
| OAuth tokens stolen from disk                                                     | Assumed                                                                                                                                   | Store tokens in the OS keychain (Windows Credential Manager, Android Keystore). Request only the `drive.appdata` scope.                 | Open, due in M5.                                                                                |
| Sync data in Drive read by other apps                                             | Verified: the app-data folder is hidden from other apps ([Google docs](https://developers.google.com/workspace/drive/api/guides/appdata)) | Use the app-data folder. End-to-end encryption is a post-1.0 suggestion.                                                                | Planned for M5.                                                                                 |
| App reads files outside chosen folders                                            | Verified: Android SAF grants only the picked tree ([Android docs](https://developer.android.com/training/data-storage/manage-all-files))  | SAF on Android. On Windows, scan only user-chosen roots.                                                                                | Planned for M3 and M4.                                                                          |
| Benchmark tools and the test book ship in a release build                         | Verified absent: a default `npm run build` has no `BENCH_RESULT` string and no `bench.epub` (checked 2026-12-11)                          | The benchmark is behind a compile-time flag (`__BENCH_ENABLED__`), true only in dev and `VITE_BENCH=1` builds.                          | Done.                                                                                           |
| The `library` plugin keeps read access to a picked Android folder across restarts | Verified: it calls `takePersistableUriPermission` with the read flag only                                                                 | Read-only grant, only for folders the user picks. A "forget folder" action must release the grant.                                      | Release action open, due in M3.                                                                 |
| A change in the vendored foliate-js brings in unreviewed code                     | Assumed                                                                                                                                   | The submodule is pinned to one commit. Update it on purpose and read the diff.                                                          | Ongoing.                                                                                        |

Today the app renders only its own generated test book and holds no tokens. Its Tauri permissions are `core:default`, `log:default` (write log lines) and `library:default` (pick a folder, list it).

Review this file whenever an input path or a dependency changes.

## Reporting a problem

Open a GitHub issue marked "security", or contact the maintainer privately if the repository has a security contact. Do not post exploit details publicly before a fix ships.
