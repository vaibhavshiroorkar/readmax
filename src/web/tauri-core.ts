// Stands in for @tauri-apps/api/core in the web build (vite.config.ts).
import { answer, type Options } from "./answers";

export function invoke<T>(
  command: string,
  args?: Record<string, unknown> | Uint8Array,
  options?: Options,
): Promise<T> {
  return answer(command, args, options) as Promise<T>;
}

/** covers.ts reads the file: a page has no address for it. */
export function convertFileSrc(path: string): string {
  return path;
}

export function addPluginListener(plugin: string): Promise<never> {
  return Promise.reject(
    new Error(`The "${plugin}" plugin needs the Readmax app.`),
  );
}
