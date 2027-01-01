# Readmax: notes for Claude sessions

## Checking the app on the Android emulator

- Take screenshots with `scripts/android/shot.ps1 -Out <file>`, not a raw
  `adb exec-out screencap`. It saves a half-size image (540x1200), about a
  quarter of the tokens, and text stays readable.
- Tap coordinates are full-size pixels: double what you read off a half-size
  shot.
- Batch a sequence of taps and waits into one command, then take one shot at
  the end. Take a shot before the next batch whenever a step can change the
  screen in a way you cannot predict (a back key, a dialog, a search).
- Read text before looking at pixels. To find a button or check a label, use
  `adb shell uiautomator dump` and read the XML. Take a shot only to judge
  layout or looks.
- Scroll to the top before tapping fixed coordinates. On a scrolled page a
  remembered tap can land on a book instead.

- To reach a server on this PC from the emulator, use
  `adb reverse tcp:<port> tcp:<port>` and `127.0.0.1:<port>` on the phone.
  The emulator's `10.0.2.2` route timed out from a Claude session.
- `cargo test --lib serve_for_emulator -- --ignored --nocapture` serves a
  test book for Share my library on port 41751 for ten minutes.

- A throwaway debug APK needs its own applicationId (for example
  `com.readmax.myfiles`), or `adb install` replaces the installed Readmax.
  Check the id before installing: `aapt2 dump packagename <apk>` (in the
  SDK's `build-tools`). A hand edit of `gen/android/app/build.gradle.kts`
  was undone before one build and the APK replaced `com.readmax.app` (seen
  2026-12-20). Edit, build and `git checkout` that file in one script.
  `--config '{"identifier":"..."}'` as for Windows fails on Android: Tauri
  then looks for `gen/android/.../java/com/readmax/<id>` (tried 2026-12-21).

- To run JavaScript in the app on the emulator (debug APK), forward the
  WebView's DevTools socket and send `Runtime.evaluate` over its WebSocket:
  `adb shell cat /proc/net/unix` names `webview_devtools_remote_<pid>`, then
  `adb forward tcp:9333 localabstract:<that name>` and read
  `http://127.0.0.1:9333/json`. `window.__TAURI_INTERNALS__.invoke` calls
  app commands from there. This is how sync was tested with a fake second
  device in Drive.

## Rust and the Google client on this PC

- Windows sign-in needs `~/.readmax/google-client.env` (README, "Google
  sign-in setup"). It is outside git on purpose; never commit its values.

## Driving a debug build

- A Windows test build has its own sign-in, data folder and books folder,
  all named after its identifier (`src-tauri/src/identity.rs`). A debug build
  with the real identifier runs as `com.readmax.app.debug`. So it starts
  signed out, and signing out or switching accounts in one is safe.
- That holds from 0.5.7 on. A debug build of an older commit still uses the
  user's real sign-in and syncs with their real Drive: do not run one.
- Do not sign a test build in to the user's real account: it would then sync
  with the real Drive like any other device.
- A release build (not `--debug`) with the real identifier is the real app:
  it uses the real sign-in and library. Give it another identifier.
- A test window looks like the real Readmax. Open it only while a check runs
  and close it at once: on 2027-01-01 one that stayed open was signed in to
  the user's real account. It was closed before a library was chosen, so
  nothing synced.
- Do not press Update in a test build: the installer replaces the installed
  Readmax.

- Windows: `npx tauri build --debug --no-bundle --config
'{"identifier":"com.readmax.check"}'`, then start `readmax.exe` with
  `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9333`. The
  other identifier gives an empty data folder and gets past the
  single-instance hand-over to an installed Readmax that is running.
- Started from the Bash or PowerShell tool, a test build shows plain covers
  and logs "asset protocol not configured to allow the path": Windows gives
  those tools their own copy of the AppData folders (Releasing, step 7). To
  judge covers, start it with `run_in_terminal` (seen 2026-12-29).
- Android debug APK: `adb forward tcp:9444 localabstract:<socket>`, the
  socket being the `webview_devtools_remote_<pid>` in `/proc/net/unix`.
  The Internet tab's WebView shows up as a page there too.
- Then `node scripts/debug/cdp-eval.mjs <port> <url-part> "<js>"` runs
  JavaScript in a page. Use it, not Playwright's `connectOverCDP`, which
  takes over downloads (the Internet tab then never sees them).
- A navigation started by script has no user gesture, so Chromium's Back
  skips it (`canGoBack()` is false). Test Back after a real tap.
- `adb shell input swipe` with no movement is not a long press in a book.
  Send `input motionevent DOWN x y`, wait a second, then `UP` (2026-12-26).
- With more than one emulator attached, set `ANDROID_SERIAL`, or `adb` and
  `shot.ps1` can reach another project's.
- If `adb devices` says "unauthorized" for an emulator you started, it came
  back from an old snapshot. Start it again with `-no-snapshot` (2027-01-01).
- In Git Bash, set `MSYS_NO_PATHCONV=1` before `adb shell` with a
  `/sdcard/...` path, or Bash rewrites it into a Windows path.

## Working on the page

- Iterate on layout and CSS in the browser first: `npm run dev`, with the
  window set to phone width. Build the APK once, at the end, to confirm on
  Android. A debug APK build takes minutes; a page reload takes a second.
- Stop the dev server before `scripts/ci_local.sh`, by its node process
  (`taskkill /PID <pid> /T /F`). Stopping the shell task that started it
  leaves node running on Windows; it locks `node_modules` and `npm ci` fails
  with EPERM.

- A file written with Python's `Path.write_text` gets CRLF line ends on
  Windows. Git still stores LF, but Prettier's check in the pre-push hook
  reads the working copy and fails. Write `path.write_bytes(s.encode())`, or
  run `npx prettier --write` on the file afterwards.

- The web version needs `npm run build:core` once (the Rust library as
  WebAssembly, into the git-ignored `src/web/pkg`), and again after a change
  in `src-tauri/core` or `src-tauri/web`. It uses the Android NDK's clang.
- `npm run test:web` runs the tests that use that build; `npm test` leaves
  them out. A new command must be listed in `src/web/commands.ts`.
- To try the real web build: `npx vite build --mode web`, then
  `npx vite preview --mode web --outDir dist-web --host 127.0.0.1` and open
  `/app/`. `localhost` and `127.0.0.1` keep separate libraries.

## Working in a worktree

- A fresh worktree needs `git submodule update --init`, `npm ci` and
  `npm run assets` (or a copy of `src-tauri/dictionary/` from the main
  checkout) before the Rust build or the tests run.
- Pointing `CARGO_TARGET_DIR` at the main checkout's `src-tauri/target`
  saves a full Rust build, but the Android build then skips writing
  `TauriActivity.kt` into this worktree's `gen/android/.../generated/`.
  Copy that file from the main checkout before `tauri android build`.
- Share that target folder only while no other session builds in it. Two
  builds at once replace each other's files, and a doctest then fails on a
  missing file (seen 2026-12-16). With several sessions running, give the
  worktree its own target folder: one full build, about 10 minutes.
- Copying another worktree's `src-tauri/target` is quick (19 GB in 18 s),
  but the Android build then takes the Kotlin plugin from that worktree. Run
  `cargo clean -p tauri-plugin-library -p readmax` first, once as it is and
  once with the Android `--target`. Check the `:tauri-plugin-library` path
  in `gen/android/tauri.settings.gradle` (seen 2026-12-26).

## When builds run out of memory

- rustc or cl.exe crashing with `STATUS_STACK_BUFFER_OVERRUN`
  (0xc0000409) or "LLVM ERROR: out of memory" means the PC's committed
  memory is nearly used up, not a code error. Check it with
  `(Get-CimInstance Win32_OperatingSystem).FreeVirtualMemory`; under about
  5 GB free, build with `CARGO_BUILD_JOBS=2` (seen 2026-12-19, about 120 of
  131 GB committed with no process to account for it; a restart frees it).
- A crash like that can leave a crate marked fresh with its file missing:
  "crate `hyper` required to be available in rlib format, but was not
  found". Run `cargo clean -p <crate>` for each crate named, then build
  again.

- In a Release run the same shortage can show as thousands of "cannot find
  `Option`" errors in a crate such as `rustls`. Look for the first error:
  `os error 1455` or `LNK1102: out of memory` (seen on 0.5.16, 2026-12-28).
  Free the memory (a restart did), start the runner again, and run
  `gh run rerun <id> --failed`: the finished Android build is kept.

## Before pushing Rust

- The pre-push CI also runs clippy for Android (arm64), where
  Windows-only code counts as unused and fails. Gate it with
  `#[cfg(desktop)]`, and run that step alone first: it is the clippy line in
  `scripts/ci_local.sh` under "Android check".
- A Tauri command with more than 7 arguments fails clippy. Take one
  `Deserialize` struct from the page instead.

## Process

- Run `git fetch` and compare `main` with `origin/main` before starting.
  Other sessions release from their own worktrees, so this checkout's main
  can be several releases behind (seen 2026-12-17: five releases, and the
  book sync design was already built).

- A medium UI feature gets one short design note, approved once. Skip a
  separate plan document unless the work spans several sessions.
- One session per feature. Start a fresh one for the next feature; the
  spec, the plan and `docs/PENDING.md` carry the context.

## Releasing

1. Mark the item "Released in X.Y.Z" in `docs/PENDING.md` and commit it.
   The next step refuses to run while tracked files have changes.
2. `npm run release:prepare -- X.Y.Z "short title"` bumps every version
   file, stamps the changelog, commits and tags. It also refuses an empty
   Unreleased section. If it stops at `cargo update ... --offline` with
   "no matching package" (the local crate index lacks entries; seen on
   0.4.35), undo its edits with `git checkout -- <the bumped files>`, run
   `cargo fetch` in `src-tauri` (it reads Cargo.lock and changes nothing),
   and run it again.
3. Start the release runner on this PC, detached so that a session
   restart does not kill it mid-job (that happened on 0.4.25), and with
   Git first on PATH so that `bash` in the workflow means Git Bash, not
   WSL. In PowerShell:
   ```powershell
   $env:Path = "C:\Program Files\Git\usr\bin;C:\Program Files\Git\bin;" + $env:Path
   Start-Process "$env:USERPROFILE\actions-runner-readmax\run.cmd" -WorkingDirectory "$env:USERPROFILE\actions-runner-readmax" -WindowStyle Hidden -PassThru
   ```
   The Release run waits in the queue until the runner is online. The
   two build jobs take about 40 minutes; the publish job then runs on a
   GitHub-hosted runner. When the build jobs end, stop the runner with
   `taskkill /PID <pid> /T /F`.
   A restart of the Claude app (an update, for example) can still kill a
   runner started this way, and the Release run then stays queued with no
   error (seen on 0.5.20: almost two hours lost). If you can, start
   `run.cmd` as a background task of the session instead. After an app
   restart, check that the runner is online:
   `gh api repos/vaibhavshiroorkar/readmax/actions/runners`. If it is not,
   start it again, let the run end, then `gh run rerun <id> --failed`.
4. Push: `git push origin HEAD:main vX.Y.Z` (the pre-push hook runs the CI).
   If main moves during that CI, GitHub rejects main but still takes the
   tag, even with `--atomic` (seen three times on 0.4.20), and a Release
   run starts from a commit that is not on main. Its publish job refuses
   to publish such a commit, but cancel the run anyway, delete
   the local tag, rebase, run `release:prepare` again, and push with
   `+refs/tags/vX.Y.Z`. When other sessions are pushing, ask them to hold
   main first.
   A push that ends with exit 141 after "All CI steps passed" pushed
   nothing: git opens the SSH connection before the hook, and GitHub drops
   it while a slow CI runs (seen on 0.4.40 after 7 minutes). Check with
   `git ls-remote origin refs/heads/main` and push again; the second CI is
   faster from its caches. If it fails again, push over HTTPS:
   `git push https://github.com/vaibhavshiroorkar/readmax.git HEAD:main`.
   HTTP holds no connection open during the hook. Seen 2026-12-21: two
   SSH pushes got exit 141 and the HTTPS push went through.
   To put new `site/` text live together with the release: push the release
   and tag first, then the text as its own commit with `[skip ci]` in its
   message, and start the runner after both pushes. The release's own Pages
   run publishes them together (done for 0.5.19). A change to `pages.yml`
   in the release starts a Pages run too, with the previous release's app.
5. Watch the Release run by the FULL commit SHA:
   `gh run list --workflow release.yml --commit <full sha>`. A short SHA
   finds nothing. Before waiting, confirm the tag with
   `git ls-remote origin refs/tags/vX.Y.Z` and that a run is listed; a watcher
   must stop with an error if either is missing (0.5.5: the network dropped
   and it waited on nothing). If the Android job fails with "os error 183" under
   `~/.cargo/registry/src/.../android/.tauri`, another build on this PC
   wrote the same plugin folder at once (seen on 0.4.31). Run
   `gh run rerun <id> --failed`; it passed on the rerun.
6. The publish job makes the GitHub Release in readmax itself, with the
   built-in `GITHUB_TOKEN`. Check `latest.json` and `android.json` under
   `https://github.com/vaibhavshiroorkar/readmax/releases/latest/download/`.
   Its last step starts the Pages run, which publishes the web version from
   the new tag and `site/` from main. Check that run too: if it did not
   start or failed, the site stays as it was; start one with
   `gh workflow run pages.yml --ref main` (add `-f tag=vX.Y.Z` for an older
   release). Never rerun a failed one: a rerun after "No artifacts named
   github-pages" finds two and fails too (seen on 0.5.13). Then read the
   live page. A push that changes `site/` publishes at once, with the web
   version of the latest release; a push to `src/` alone publishes nothing.
7. Update Readmax on this PC, without asking:
   `powershell -File scripts/release/install-local.ps1 X.Y.Z`. It downloads
   the setup, installs it silently, checks the exe version, and restarts
   Readmax if it was open. The uninstall entry in the registry can show an
   old version; the exe's version is the true one.
   Run it from the app's Terminal panel (`run_in_terminal`), not from the
   Bash or PowerShell tool. Those tools run inside the Claude app, and
   Windows gives that app its own copy of `%LOCALAPPDATA%\Readmax` and
   `%APPDATA%\com.readmax.app` under `Packages\Claude_*\LocalCache`. An
   install from there reports the new version but can leave the user's
   Readmax old (seen 2026-12-22). A Readmax started from those tools also
   uses that copy's own library, sync settings and device id.
