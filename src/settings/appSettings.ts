// Settings Rust acts on (src-tauri/src/app_settings.rs). Reader settings
// live in src/reader/settings/settings.ts instead.
import { invoke } from "@tauri-apps/api/core";

export interface AppSettings {
  /** Windows: the close button hides Readmax to the tray instead of quitting. */
  closeToTray: boolean;
}

export function getAppSettings(): Promise<AppSettings> {
  return invoke("get_app_settings");
}

export function setAppSettings(settings: AppSettings): Promise<void> {
  return invoke("set_app_settings", { settings });
}
