// Stands in for @tauri-apps/plugin-process and plugin-updater: the web
// version has no install to update or restart.
function needsApp(): Promise<never> {
  return Promise.reject(new Error("Updates need the Readmax app."));
}

export const check = needsApp;
export const relaunch = needsApp;
