// Google search for text selected in a book. Rust builds the link from the
// text (src-tauri/src/web_search.rs); the page never names an address.
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { Bounds } from "../../ui/bounds";
import { isAndroid } from "../../ui/platform";

/** Windows shows Google in Readmax's own sheet. Android raises a Chrome
 *  sheet by itself, and the web version opens a browser tab. */
export const hasGoogleSheet = () => !__WEB__ && !isAndroid;

/** Android's Chrome sheet, or the user's browser. */
export const searchInBrowser = (text: string) =>
  invoke<void>("search_web", { text });

export const openGoogle = (text: string, bounds: Bounds) =>
  invoke<void>("google_open", { text, bounds });
export const placeGoogle = (bounds: Bounds) =>
  invoke<void>("google_bounds", { bounds });
export const showGoogle = (visible: boolean) =>
  invoke<void>("google_visible", { visible });
export const googleBack = () => invoke<void>("google_back");
export const googleInBrowser = () => invoke<void>("google_in_browser");
export const closeGoogle = () => invoke<void>("google_close");

/** Escape pressed inside Google, whose keys never reach this page. */
export const onGoogleEscape = (f: () => void) =>
  listen<void>("google-escape", f);
