// What each device writes to the user's Drive: one JSON file holding the
// place of every book it last turned a page in. Only that device writes the
// file, so two devices never write the same one; others read it and take
// what is newer (docs/superpowers/specs/2026-12-14-sync-design.md).
import type { Locator } from "../reader/engine/locator";

export type DeviceKind = "android" | "windows";

/** One of a device's own page turns. */
export interface OwnPosition {
  hash: string;
  locator: Locator;
  /** When the page turned, in Unix ms, on that device's clock. */
  updatedAt: number;
}

/** A page turn from another device, as the store applies it. */
export interface SyncedPosition extends OwnPosition {
  device: string;
}

export interface DeviceFile {
  version: 1;
  device: string;
  kind: DeviceKind;
  positions: OwnPosition[];
}

const PREFIX = "positions-";
const SUFFIX = ".json";

export function fileName(device: string): string {
  return `${PREFIX}${device}${SUFFIX}`;
}

/** The device a file belongs to, or null for a file that is not ours. */
export function deviceOf(name: string): string | null {
  if (!name.startsWith(PREFIX) || !name.endsWith(SUFFIX)) return null;
  const device = name.slice(PREFIX.length, -SUFFIX.length);
  return device || null;
}

export function buildDeviceFile(
  device: string,
  kind: DeviceKind,
  positions: OwnPosition[],
): string {
  const file: DeviceFile = { version: 1, device, kind, positions };
  return JSON.stringify(file);
}

function isLocator(value: unknown): value is Locator {
  if (!value || typeof value !== "object") return false;
  const l = value as Record<string, unknown>;
  if (typeof l.fraction !== "number") return false;
  if (l.kind === "cfi") return typeof l.cfi === "string";
  if (l.kind === "page")
    return typeof l.index === "number" && typeof l.total === "number";
  return false;
}

function isOwnPosition(value: unknown): value is OwnPosition {
  if (!value || typeof value !== "object") return false;
  const p = value as Record<string, unknown>;
  return (
    typeof p.hash === "string" &&
    typeof p.updatedAt === "number" &&
    isLocator(p.locator)
  );
}

/** Reads another device's file. Throws, naming what is wrong, when it is
 *  not one: a newer Readmax may have written a format this one cannot read. */
export function parseDeviceFile(text: string): DeviceFile {
  const data = JSON.parse(text) as Partial<DeviceFile>;
  if (data.version !== 1)
    throw new Error(`sync file version ${String(data.version)} is not 1`);
  if (typeof data.device !== "string" || !data.device)
    throw new Error("sync file names no device");
  if (data.kind !== "android" && data.kind !== "windows")
    throw new Error(`sync file has an unknown device kind`);
  if (!Array.isArray(data.positions))
    throw new Error("sync file has no positions list");
  // One bad record should not cost the others.
  const positions = data.positions.filter(isOwnPosition);
  return { version: 1, device: data.device, kind: data.kind, positions };
}

/** The newest page turn per book across other devices' files. */
export function newestPositions(
  files: readonly DeviceFile[],
  self: string,
): SyncedPosition[] {
  const best = new Map<string, SyncedPosition>();
  for (const file of files) {
    if (file.device === self) continue;
    for (const p of file.positions) {
      const seen = best.get(p.hash);
      if (!seen || p.updatedAt > seen.updatedAt)
        best.set(p.hash, { ...p, device: file.device });
    }
  }
  return [...best.values()];
}

/** A move of 2% of the book or more: worth telling the reader about. */
export function isLargeJump(from: number, to: number): boolean {
  return Math.abs(to - from) >= 0.02;
}

/** How a notice names the other device. */
export function deviceLabel(other: DeviceKind, self: DeviceKind): string {
  const noun = other === "android" ? "phone" : "PC";
  return other === self ? `your other ${noun}` : `your ${noun}`;
}
