# E-ink devices to test on (M4 research)

Date: 2026-12-21. Closes the M4 research item "which e-ink devices to test
on" in [PENDING.md](../../PENDING.md). Buying a device is the user's call and
needs their OK; nothing has been bought.

## Recommendation

**Buy one device first: the Boox Go 7 (black and white), about $270.**

- Boox is the biggest Android e-ink maker and the only one with a refresh
  SDK (below). Most e-ink users Readmax would reach own one (assumed, from
  how often Boox appears in reviews and rival issue trackers).
- Android 13 with Google Play, so the WebView updates from Play. A Readest
  user reported WebView 137 on it, working "quite well".
- Black and white is the harder case for ghosting and the one the e-ink
  mode was built for.

**Second, only if the first leaves questions:** a non-Onyx device with an
older WebView, to test the plain black-flash path with no SDK. The Bigme B7
Pro BW (Android 14, Google Play) or the Meebook M8 (Android 14). Prices not
found; see the table.

Skip for now: Hisense A9 (Android 11, a 2022 phone), Supernote (no working
Play services), and any device stuck on WebView 86 (below).

## The WebView is the real risk

- Readmax is built by Vite 8 for modern browsers. Assumed: Vite's default
  target needs about Chrome 107 or newer; check `build.target` in the Vite
  docs for version 8. An older WebView may not load the app at all.
- Older Boox devices on Android 9 ship an Onyx-signed WebView 86, and they
  refuse Google's WebView updates. Verified, [turnleaf PR #4](https://github.com/JorenVdV/turnleaf/pull/4).
- Reports from Readest's issue on locked WebViews. Verified,
  [readest #827](https://github.com/readest/readest/issues/827):
  - Boox Go 7: WebView 137, Oct 2025.
  - Supernote Nomad: WebView 83, no working Play services.
  - Musnap Aura C: stuck near 86, Jun 2026.
  - Readest's fix (0.11.4): use whichever WebView package the user
    installs. Readest needs WebView 110 or newer, per its maintainer.
- Current Google WebView: 159 per Google's notes, 160 per 9to5Google,
  Dec 2026. Verified, [Google release notes](https://support.google.com/product-documentation/answer/14343500),
  [9to5Google](https://9to5google.com/2026/12/14/december-2026-google-system-updates/).

**Action that needs no device:** show a clear "your WebView is too old"
message instead of a blank screen. Suggested for PENDING.md.

## Devices current in 2026

Prices are US list prices unless marked, checked 2026-12-21 through the
sources linked. "WebView" is what a user or review reported, not measured by
Readmax.

| Device                   | Screen                      | Android, Play                         | WebView                      | Speed notes                                        | Price                                                                                                                                                                                       |
| ------------------------ | --------------------------- | ------------------------------------- | ---------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Boox Go 7**            | 7", Carta 1300 B&W, 300 ppi | 13, Play                              | 137 (readest #827, Oct 2025) | Snapdragon 680, 4 GB; reviewers call it snappy     | $269.99 ([templacity](https://templacity.com/boox/best-boox-ereader/)); India about Rs 46,155 from an importer ([Tanotis](https://www.tanotis.com/products/boox-7-go-7-e-ink-tablet-black)) |
| Boox Go Color 7 Gen II   | 7", Kaleido color           | 13, Play                              | Unknown                      | Same class as Go 7 (assumed)                       | $289.99 (templacity)                                                                                                                                                                        |
| Boox Palma 2 Pro         | 6.13", color, phone shape   | 15, Play                              | Unknown                      | Unknown                                            | $399.99 ([templacity](https://templacity.com/boox/boox-palma-2-pro/), [Boox shop](https://shop.boox.com/products/palma2pro))                                                                |
| Boox Go 6 Gen II         | 6"                          | 11, update to 13 rolling out Sep 2026 | Unknown                      | Unknown                                            | Not checked                                                                                                                                                                                 |
| Bigme B7 Pro / B7 Pro BW | 7", color or B&W            | 14, Play                              | Unknown                      | Vendor claims up to 80 fps after a firmware update | B7 about $309 to $328 ([BookBeam](https://www.bookbeam.tools/blog/best-android-e-ink-tablets/)); Pro unknown                                                                                |
| Meebook M8               | 7.8"                        | 14, Play (assumed)                    | Unknown                      | Irregular firmware updates on its predecessor      | Unknown                                                                                                                                                                                     |
| Hisense A9               | 6.1" phone                  | 11, Play                              | Unknown                      | Snapdragon 662; a 2022 design; A10 rumoured        | Not checked                                                                                                                                                                                 |

Sources for the table: Go 7, [TechRadar](https://www.techradar.com/tablets/ereaders/onyx-boox-go-7-review) and
[MobileSyrup](https://mobilesyrup.com/2025/06/28/boox-go-7-e-reader-review/);
Go Color 7 Gen II, [GSMchoice](https://www.gsmchoice.com/en/compare/onyx-boox-go-color-7-gen-ii-vs-onyx-boox-palma-2-pro/);
Go 6 Gen II, [the-ebook-reader.com](https://blog.the-ebook-reader.com/2026/09/24/onyx-updating-boox-go-6-gen-ii-to-android-13/);
Bigme, [Parka Blogs](https://www.parkablogs.com/content/bigme-b7-pro-colour-epaper-tablet-review) and
[Bigme's blog](https://store.bigme.vip/blogs/news/bigme-s-biggest-firmware-upgrade-yet-hibreak-pro-color-hibreak-dual-b7-pro-series-push-fast-refresh-e-paper-up-to-80-fps);
Meebook, [Good e-Reader](https://goodereader.com/blog/?p=393338) and
[eWritable](https://ewritable.net/brands/meebook/tablets/meebook-p78-pro/);
Hisense, [Liliputing](https://liliputing.com/hisense-a9-e-ink-smartphone-now-available-with-up-to-8gb-of-ram-and-256gb-of-storage/) and
[Notebookcheck](https://www.notebookcheck.net/Hisense-teases-a-new-E-Ink-smartphone.1317036.0.html).

No one has published WebView page-turn speed on any of these (also noted in
COMPETITORS.md). The one data point: a Tauri reader on a Boox Go 6 stalled
over 1 s on JavaScript unzip and hashing (COMPETITORS.md, maibuk PR #918).
Readmax unzips and hashes in Rust, so that cost should not apply (assumed).

## The Onyx SDK for refresh control

- **What it is:** Onyx's Android libraries, group `com.onyx.android.sdk`, on
  Onyx's own Maven at `repo.boox.com`. `onyxsdk-device` holds
  `EpdController`, which can refresh the screen or a region with a chosen
  update mode, and set a view's default mode. Verified from the
  [official demo's README](https://github.com/onyx-intl/OnyxAndroidDemo) as
  quoted by [codekk](https://p.codekk.com/detail/61c09955982bbb7260281db2),
  and the [unofficial SDK docs](https://progressive-kiwi.github.io/onyx-inking-unofficial-docs/reference/epdcontroller.html).
  The unofficial docs say they are AI-written reverse engineering: treat the
  method details as assumed.
- **Versions:** `onyxsdk-device` 1.2.31, last release Feb 2026;
  `onyxsdk-base` unmaintained since Oct 2020. Same unofficial docs.
- **Catches** (same source, assumed until built):
  - Most classes are hidden Android APIs. They need the `hiddenapibypass`
    library started in `Application.attachBaseContext`.
  - The base POM names dependencies that no public repo has; use
    `transitive = false`.
  - Google Play's stance on hidden-API bypass is unknown here; check before
    shipping it in the Play build.
- **Boox users can already set a refresh mode per app** in the system
  settings, without any SDK. Verified (snippet), COMPETITORS.md, "E-ink".

**Plan:** keep the 120 ms black flash (`src/reader/engine/eink.ts`). On the
Go 7, first answer the open PENDING item: does the flash clear ghosting, and
is 120 ms long enough? Add an Onyx full refresh only if the flash falls short.
Then load the SDK by reflection on devices whose manufacturer is ONYX, so other
devices and the Windows build carry nothing.
