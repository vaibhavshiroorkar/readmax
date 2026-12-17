// Each device's settings, groups, tags and book order in Drive:
// `settings-<device>.json` in the app-data folder, beside its positions,
// places and book list files. Its own file, so an older Readmax, which reads
// only the files it knows, keeps syncing the rest.
import type { DeviceKind } from "./deviceFile";
import { parseRegisters, type Registers } from "./registers";

export interface SettingsFile {
  version: 1;
  device: string;
  kind: DeviceKind;
  registers: Registers;
}

export const SETTINGS_PREFIX = "settings-";
const SUFFIX = ".json";

export const settingsFileName = (device: string) =>
  `${SETTINGS_PREFIX}${device}${SUFFIX}`;

export function settingsDeviceOf(name: string): string | null {
  if (!name.startsWith(SETTINGS_PREFIX) || !name.endsWith(SUFFIX)) return null;
  return name.slice(SETTINGS_PREFIX.length, -SUFFIX.length) || null;
}

export function buildSettingsFile(
  device: string,
  kind: DeviceKind,
  registers: Registers,
): string {
  const file: SettingsFile = { version: 1, device, kind, registers };
  return JSON.stringify(file);
}

/** Throws, naming what is wrong, for a file this version cannot read. */
export function parseSettingsFile(text: string): SettingsFile {
  const data = JSON.parse(text) as Partial<SettingsFile>;
  if (data.version !== 1)
    throw new Error(`settings file version ${String(data.version)} is not 1`);
  if (typeof data.device !== "string" || !data.device)
    throw new Error("settings file names no device");
  if (data.kind !== "android" && data.kind !== "windows")
    throw new Error("settings file has an unknown device kind");
  return {
    version: 1,
    device: data.device,
    kind: data.kind,
    registers: parseRegisters(data.registers),
  };
}
