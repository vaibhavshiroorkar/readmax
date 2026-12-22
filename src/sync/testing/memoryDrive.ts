// For tests: Drive's app-data folder and localStorage, in memory.
import { vi } from "vitest";
import type { DriveFile } from "../drive";

type Stored = DriveFile & { body: string };

/** One account's app-data folder. */
export function memoryDrive(initial: Record<string, string> = {}) {
  const files = new Map<string, Stored>();
  let tick = 0;
  const add = (name: string, body: string) => {
    const id = `${name}#${++tick}`;
    const modifiedTime = new Date(tick).toISOString();
    files.set(id, { id, name, body, modifiedTime });
    return id;
  };
  for (const [name, body] of Object.entries(initial)) add(name, body);
  return {
    files,
    names: () => [...files.values()].map((f) => f.name).sort(),
    body: (name: string) =>
      [...files.values()].find((f) => f.name === name)?.body,
    store: {
      listAll: vi.fn(async () =>
        [...files.values()].map(({ id, name, modifiedTime }) => ({
          id,
          name,
          modifiedTime,
        })),
      ),
      download: vi.fn(async (_t: string, id: string) => files.get(id)!.body),
      create: vi.fn(async (_t: string, name: string, body: string) =>
        add(name, body),
      ),
      update: vi.fn(async (_t: string, id: string, body: string) => {
        const modifiedTime = new Date(++tick).toISOString();
        files.set(id, { ...files.get(id)!, body, modifiedTime });
      }),
      remove: vi.fn(async (_t: string, id: string) => {
        files.delete(id);
      }),
    },
  };
}

/** Two accounts behind one store: the token says which one a call uses. */
export function twoAccounts(
  oldFiles: Record<string, string>,
  newFiles: Record<string, string> = {},
) {
  const old = memoryDrive(oldFiles);
  const fresh = memoryDrive(newFiles);
  const pick = (t: string) => (t === "old-token" ? old : fresh).store;
  const store = {
    listAll: (t: string) => pick(t).listAll(),
    download: (t: string, id: string) => pick(t).download(t, id),
    create: (t: string, n: string, b: string) => pick(t).create(t, n, b),
    update: (t: string, id: string, b: string) => pick(t).update(t, id, b),
    remove: (t: string, id: string) => pick(t).remove(t, id),
  };
  return { old, fresh, store };
}

export function memoryStorage(values: Record<string, string> = {}) {
  const map = new Map(Object.entries(values));
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}
