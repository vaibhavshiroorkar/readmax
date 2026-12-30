// Stands in for @tauri-apps/api/app. history.ts hears the browser's Back
// button, so there is no Android back key to hear.
import { version } from "../../package.json";

export function onBackButtonPress(): Promise<{
  unregister: () => Promise<void>;
}> {
  return Promise.resolve({ unregister: () => Promise.resolve() });
}

export function getVersion(): Promise<string> {
  return Promise.resolve(version);
}
