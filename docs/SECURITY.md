# Security

ReadMax opens files it did not create (books, PDFs, comic archives) and will hold Google sign-in tokens. Both are attack paths.

## What is worth protecting

- The user's Google account access: the OAuth tokens used for sync.
- The user's files outside the folders they chose.
- The user's reading data: library, positions and highlights.

## Vulnerabilities and countermeasures

| Risk                                                                  | Label                                                                                                                                     | Countermeasure                                                                                                                          | Status                                                                                          |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Scripts inside an EPUB run in the app WebView and call Tauri commands | Assumed (EPUB is HTML and can carry scripts)                                                                                              | Render book content in a sandboxed iframe with scripts disabled. Set a strict Content Security Policy. Keep Tauri capabilities minimal. | Open, due in M2. The CSP is `null` today, which is safe only while no book content is rendered. |
| Zip bombs or path traversal in CBZ/EPUB archives                      | Assumed                                                                                                                                   | Unpack in Rust with size limits. Never write archive entries to disk by their own names.                                                | Open, due in M2.                                                                                |
| Malformed PDFs exploit the PDF engine                                 | Assumed                                                                                                                                   | Keep PDF.js current. Run it in the WebView sandbox, not with native privileges.                                                         | Open, due in M2.                                                                                |
| OAuth tokens stolen from disk                                         | Assumed                                                                                                                                   | Store tokens in the OS keychain (Windows Credential Manager, Android Keystore). Request only the `drive.appdata` scope.                 | Open, due in M5.                                                                                |
| Sync data in Drive read by other apps                                 | Verified: the app-data folder is hidden from other apps ([Google docs](https://developers.google.com/workspace/drive/api/guides/appdata)) | Use the app-data folder. End-to-end encryption is a post-1.0 suggestion.                                                                | Planned for M5.                                                                                 |
| App reads files outside chosen folders                                | Verified: Android SAF grants only the picked tree ([Android docs](https://developer.android.com/training/data-storage/manage-all-files))  | SAF on Android. On Windows, scan only user-chosen roots.                                                                                | Planned for M3 and M4.                                                                          |

Today (v0.1.0) the app renders no outside content and holds no tokens. Its only Tauri permission is `core:default`.

Review this file whenever an input path or a dependency changes.

## Reporting a problem

Open a GitHub issue marked "security", or contact the maintainer privately if the repository has a security contact. Do not post exploit details publicly before a fix ships.
