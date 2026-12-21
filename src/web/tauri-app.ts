// Stands in for @tauri-apps/api/app. The browser's own Back button works on
// the web, so there is no Android back key to hear.
export function onBackButtonPress(): Promise<{
  unregister: () => Promise<void>;
}> {
  return Promise.resolve({ unregister: () => Promise.resolve() });
}

export function getVersion(): Promise<string> {
  return Promise.reject(new Error("The web version has no installed app."));
}
