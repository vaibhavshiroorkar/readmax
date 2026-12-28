# Readmax

Readmax is an EPUB, PDF, CBZ comic, Kindle (MOBI, AZW3, without DRM) and FB2
reader for Windows and Android.
Keep your library and reading progress in sync through your own Google Drive.

**[Get the latest release](https://github.com/vaibhavshiroorkar/readmax/releases/latest)** or [try the sample books](#sample-books).

On Windows, add a folder and browse by series, shelf or tag.
Open a book, select a word for an offline definition, then close the book and reopen it to check your place.
You can also browse Project Gutenberg from the app.

The Android build is still in testing. See [pending phone checks](docs/PENDING.md) for the remaining work.

## Install

Download from the [latest release](https://github.com/vaibhavshiroorkar/readmax/releases/latest):

- **Windows:** run `Readmax_<version>_x64-setup.exe`. SmartScreen may warn about an unknown publisher, because the installer is not code-signed: choose "More info", then "Run anyway". Readmax updates itself after that.
- **Android:** install `Readmax_<version>_arm64.apk`. Readmax offers each new version from inside the app (Settings, About). With [Obtainium](https://github.com/ImranR98/Obtainium), add `https://github.com/vaibhavshiroorkar/readmax`.

Every release since 0.4.0 is here. Until 0.4.36 they were published in a separate repo, readmax-releases, which is deleted. A copy older than 0.4.36 never learned the new address, so it finds no updates: install the latest release from this repo by hand once. If Obtainium watched readmax-releases, point it at this repo instead.

To make a release: `npm run release:prepare -- X.Y.Z "title"`, then push main and the tag. The Release workflow builds, signs and publishes the GitHub Release here, with the update files. Signing keys live in `%USERPROFILE%\\.readmax-keys` (see its README.txt); CLAUDE.md, Releasing, has the full steps.

## Get the code

foliate-js is a git submodule, so clone with it:

```
git clone --recurse-submodules https://github.com/vaibhavshiroorkar/readmax.git
```

In an existing clone: `git submodule update --init`.

## Run

Needs Rust, Node 24, and on Windows the WebView2 runtime (built into Windows 11).

```
npm install
npm run tauri dev
```

The first build downloads Open English WordNet (11 MB, checked against a pinned hash) for the offline dictionary. Rust embeds the result, so run `npm run assets` once before `cargo` commands on a fresh clone.

## Test

Runs every CI step locally: typecheck, lint, format check, tests, builds and clippy.

```
bash scripts/ci_local.sh
```

To run it before every push (the hook skips the slow Android APK build, which GitHub CI runs):

```
git config core.hooksPath .githooks
```

## Sample books

`npm run samples` writes test books to `samples/generated/`: a novel, a PDF, a comic, and `scripted.epub`, whose scripts must not run. Open them with "Open a file". It also writes `samples/generated/library/`, a messy folder to add with "Add a folder": it holds junk the rules leave out, a duplicate, and series found three different ways.

## Benchmarks

Dev builds show a "Benchmarks (dev)" button in the library sidebar. Each run writes one log line (`BENCH_RESULT` or `SCAN_RESULT`) with the full JSON result: stdout on Windows, logcat on Android.

On Windows, `npm run tauri dev`, then open the benchmark screen.

On an Android device or emulator (needs the Android SDK, NDK and `ANDROID_HOME`, `NDK_HOME` set), build an APK with the benchmark included and running on start:

```
VITE_BENCH=1 VITE_BENCH_AUTORUN=1 npm run tauri android build -- --debug --apk
adb install -r src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk
adb logcat | grep -E "BENCH_RESULT|SCAN_RESULT"
```

For the folder-scan test, `bash scripts/bench/push-scan-folder.sh` puts a 500-file tree in `Download/ReadmaxScanTest`. In the app, open Folder scan and pick that folder.

## Google sign-in setup (once, free)

Sync keeps a hidden folder in each reader's own Google Drive. Readmax needs one Google Cloud project for that, owned by the maintainer. It asks only for `drive.appdata`, a non-sensitive scope, so Google's app review is not needed (see DECISIONS.md, "sync research (M5)"). Publishing still needs a homepage and a privacy policy URL: both are on GitHub Pages, from this repo's `site/` folder (workflow `pages.yml`).

In [console.cloud.google.com](https://console.cloud.google.com):

1. Create a project named `Readmax`.
2. APIs and services, Library: enable **Google Drive API**.
3. Google Auth Platform, Branding: app name `Readmax`, your support email, your developer contact email, no logo (a logo makes Google require verification).
   - Application home page: `https://readmax.shiroorkar.com/`
   - Application privacy policy link: `https://readmax.shiroorkar.com/privacy.html`
   - Authorised domains: `shiroorkar.com`. If Google asks for proof, add `shiroorkar.com` in Google Search Console with the same Google account, and put the TXT record it shows into Cloudflare, DNS.
   - Moving from the old `vaibhavshiroorkar.github.io` addresses: add the new domain first and keep the old one. Save, then verify and publish the branding if Google offers it. Remove the old domain only once the new branding is published. Then sign in once on Windows and once on the phone to check. The button names are assumed, not checked in the console.
4. Audience: user type **External**, then **Publish app** so the status reads **In production**. In "Testing", sign-ins expire after 7 days and only listed test users can sign in.
5. Data Access, Add or remove scopes: add `https://www.googleapis.com/auth/drive.appdata` and nothing else.
6. Clients, Create client, three times:
   - **Desktop app**, named `Readmax Windows`. Copy its client ID and client secret. For desktop apps Google treats the secret as public; it ships in the app.
   - **Android**, named `Readmax Android`: package `com.readmax.app`, SHA-1 `12:41:54:2D:FF:14:E7:5A:58:A0:82:D7:AB:1D:05:08:9F:5F:48:E1` (the release key, from the signed 0.4.11 APK).
   - **Android**, named `Readmax Android debug`: same package, SHA-1 `E3:A5:B7:F3:77:7D:3E:78:A8:81:9E:DB:E5:B4:0A:14:C5:FF:D9:B8` (the debug key, for emulator tests).
7. Put the Desktop client ID and secret in `~/.readmax/google-client.env`, outside git, as two lines: `READMAX_GOOGLE_CLIENT_ID=...` and `READMAX_GOOGLE_CLIENT_SECRET=...`. `src-tauri/build.rs` bakes them into Windows builds; the same two environment variables override the file. A build without them still runs, but Windows sign-in says it is not set up; the release workflow refuses to build without them. The Android clients need nothing copied: Google matches them by package and SHA-1.

## Docs

- [docs/PENDING.md](docs/PENDING.md): open work, in order.
- [docs/CHANGELOG.md](docs/CHANGELOG.md): finished work by version.
- [docs/DECISIONS.md](docs/DECISIONS.md): what was decided and why, including measurements.
- [docs/SECURITY.md](docs/SECURITY.md): what needs protecting and how.
- [docs/COMPETITORS.md](docs/COMPETITORS.md): what other readers do, what users say, and what Readmax takes from each.
