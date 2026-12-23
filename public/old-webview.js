"use strict";
// Shows a message where Readmax would otherwise be a blank page. Plain ES5
// and its own file: an engine this old cannot parse the app's code.
//
// Unpacking an EPUB with "deflate-raw" (Chrome 103) is the newest thing
// Readmax needs and does not add itself. WebViews only gain features, so an
// engine with it has the older ones too. docs/DECISIONS.md, "how old a
// WebView can be".
(function () {
  try {
    new DecompressionStream("deflate-raw");
    return;
  } catch (e) {
    // Too old: say so below.
  }
  var android = /Android/.test(navigator.userAgent);
  var title = document.createElement("h1");
  var text = document.createElement("p");
  title.textContent = android
    ? "This device's WebView is too old"
    : "This browser is too old";
  text.textContent = android
    ? "Readmax needs Android System WebView 103 or newer. Update Android System WebView and Chrome in the Play Store, then open Readmax again. If there is no update, Readmax cannot run on this device. Your books are not affected."
    : "Readmax needs a newer browser. Update it, then open Readmax again.";
  title.style.fontSize = "1.4em";
  document.body.style.cssText =
    "margin:0 auto;padding:3em 1.5em;max-width:32em;font-family:sans-serif;line-height:1.5;color:#000;background:#fff";
  // Takes the root away as well, so the app cannot start behind the message.
  document.body.innerHTML = "";
  document.body.appendChild(title);
  document.body.appendChild(text);
})();
