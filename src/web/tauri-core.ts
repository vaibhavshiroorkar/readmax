// Stands in for @tauri-apps/api/core in the web build (vite.config.ts).
import { web } from "./instance";

export function invoke<T>(
  command: string,
  args?: Record<string, unknown>,
): Promise<T> {
  return web.invoke(command, args) as Promise<T>;
}

export function convertFileSrc(path: string): string {
  return path;
}

export function addPluginListener(plugin: string): Promise<never> {
  return Promise.reject(
    new Error(`The "${plugin}" plugin needs the Readmax app.`),
  );
}
