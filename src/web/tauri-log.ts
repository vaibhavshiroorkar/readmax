// Stands in for @tauri-apps/plugin-log: lines go to the browser console.
export function info(message: string): Promise<void> {
  console.info(message);
  return Promise.resolve();
}

export function warn(message: string): Promise<void> {
  console.warn(message);
  return Promise.resolve();
}

export function error(message: string): Promise<void> {
  console.error(message);
  return Promise.resolve();
}
