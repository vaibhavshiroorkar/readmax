import { invoke } from "@tauri-apps/api/core";

export type SitePage = "home" | "help";

/** Opens a page of Readmax's website. Rust holds the addresses. */
export function openSitePage(page: SitePage): Promise<void> {
  return invoke("open_site_page", { page });
}
