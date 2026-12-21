# Platform look: one shared look or a skin per platform (M4 research)

Date: 2026-12-21. Closes the M4 research item "platform design" in
[PENDING.md](../../PENDING.md).

## Recommendation

**Keep one shared look.** Add three small per-platform touches that cost
little and that users notice: Windows overlay scrollbars, each platform's
focus style, and Android's predictive Back. Do not build a Material 3 or a
Fluent skin.

Why, in one line each:

- The current look (DECISIONS.md, "black, white and gray", system font per
  platform) already sits between the two systems. Neither looks wrong on it.
- A full skin doubles the UI work for every later feature, and the e-ink mode
  would need a third variant.
- Neither design system has a maintained web toolkit to borrow (below).

Would change it: user reports that the app "does not feel like Android" or
"like Windows", or a store reviewer flagging it. Neither has happened.

## What each system asks for

### Windows 11 (Fluent)

- **Mica:** a window backdrop tinted by the desktop wallpaper. Windows 11
  only. Verified, [Microsoft: Apply Mica in Win32 apps](https://learn.microsoft.com/windows/apps/desktop/modernize/apply-mica-win32).
- **Focus:** a two-part focus rectangle, drawn only for keyboard focus.
  Assumed from Fluent guidance; Readmax already draws its own `:focus-visible`
  rings (`library.css`, `settings.css`).
- **Scroll:** thin overlay scrollbars that grow on hover.

### Android (Material 3)

- Ripple or state layers on press, edge-to-edge drawing behind the system
  bars, bottom sheets, and predictive Back (the page peeks while the user
  drags Back).
- Material 3 Expressive is the 2025 to 2026 refresh: springier motion, shape
  morphs. Verified it has no official web toolkit (next section).

## How far a WebView app can match each

| Trait                         | Can a Tauri WebView do it?                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Cost                                                                           |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Mica backdrop                 | Yes. Tauri's `windowEffects` takes `mica` (Windows 11 only) through the `window-vibrancy` crate. The window must be `transparent: true` and the page background transparent. Verified, [tauri-utils WindowEffect](https://docs.rs/tauri-utils/2.0.1/tauri_utils/enum.WindowEffect.html), [window-vibrancy](https://github.com/tauri-apps/window-vibrancy).                                                                                                                                                                | Medium. Every opaque surface must be rethought; the book page must stay solid. |
| Fluent overlay scrollbars     | Yes. WebView2 has a supported `ScrollBarStyle` option, `FluentOverlay`, from runtime 125.0.2535.41. Verified, [CoreWebView2ScrollbarStyle](https://learn.microsoft.com/en-us/dotnet/api/microsoft.web.webview2.core.corewebview2scrollbarstyle), [Tauri ScrollBarStyle](https://jetbrains.github.io/kotlin-wrappers/kotlin-tauri-apps-api/tauri.apps.api/-scroll-bar-style/-companion/-fluent-overlay.html). Assumed: Tauri 2 exposes it as the window option `scrollBarStyle: "fluentOverlay"`; check the config schema. | Small. One config line on Windows.                                             |
| Fluent focus rectangle        | Yes, plain CSS on `:focus-visible`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Small.                                                                         |
| Material ripple, state layers | Yes, CSS and a few lines of JS. No library needed.                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Small, but must be off in e-ink mode.                                          |
| Material components           | Only by hand. Google's `@material/web` is in maintenance mode since June 2024, its engineers moved to Wiz. Verified, [MWC maintenance notice](https://github.com/material-components/material-web/discussions/5642), [9to5Google](https://9to5google.com/2024/06/25/material-web-components/). Expressive exists only in community forks.                                                                                                                                                                                 | Large if wanted: every sheet, button and list rebuilt.                         |
| Predictive Back               | Partly. It is an Android `OnBackPressedCallback` or `OnBackInvokedCallback`. With a callback registered the system animation does not run and the app must animate itself. Verified, [Android: predictive back](https://developer.android.com/guide/navigation/predictive-back-gesture). Readmax already registers its Back listener only while a layer is open (DECISIONS.md), so with no layer open the system animation runs.                                                                                          | Medium for the in-app peek animation; zero for the leave-app case.             |
| Edge-to-edge                  | Already done: the system bars take the page color (DECISIONS.md).                                                                                                                                                                                                                                                                                                                                                                                                                                                         | None.                                                                          |

## Cost of each choice

**One shared look plus touches** (recommended):

- Scrollbars: one config line, Windows only.
- Focus: already in place; check it matches Fluent's two-part ring.
- Predictive Back: check that the system animation runs with no layer open.
  The in-app peek can wait.
- About one session. One set of screens to check per feature.

**A skin per platform:**

- Two style sets for the library, the reader sheets and settings.
  Every later feature is built and checked twice, on Windows and Android.
- Mica needs a transparent window and a rethink of every surface.
- Little to lean on: Material Web is frozen. Fluent UI React exists and
  Readmax uses React, but adopting it means a second component set beside
  Readmax's own (assumed; not tried).
- Assumed several sessions up front, then about a third more UI work on each
  later feature.

## Mica, decided separately

Mica is the one Windows trait that the shared look cannot have cheaply. It
helps only the window frame and the library sidebar, not the book page,
which must stay an opaque reading color. Suggested for later, behind a
setting, if the user asks for it. Not in M4.
