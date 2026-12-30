// Books and covers as files in the browser's private disk space. A book is
// books/<hash>, a cover covers/<hash>.jpg or custom/<hash>-<version>.jpg.

export type FileFolder = "books" | "covers" | "custom";

export interface Files {
  read(folder: FileFolder, name: string): Promise<Blob | null>;
  /** Leaves nothing behind when it fails. */
  write(folder: FileFolder, name: string, data: Blob): Promise<void>;
  /** One that is not there is fine. */
  remove(folder: FileFolder, name: string): Promise<void>;
  names(folder: FileFolder): Promise<string[]>;
}

/** For a browser that keeps nothing, and for tests. */
export function memoryFiles(): Files {
  const kept = new Map<string, Blob>();
  return {
    read: (folder, name) =>
      Promise.resolve(kept.get(`${folder}/${name}`) ?? null),
    // A copy: a picked file stops opening once it is moved or changed.
    write: async (folder, name, data) => {
      const copy = new Blob([await data.arrayBuffer()], { type: data.type });
      kept.set(`${folder}/${name}`, copy);
    },
    remove: (folder, name) => {
      kept.delete(`${folder}/${name}`);
      return Promise.resolve();
    },
    names: (folder) =>
      Promise.resolve(
        [...kept.keys()]
          .filter((k) => k.startsWith(`${folder}/`))
          .map((k) => k.slice(folder.length + 1)),
      ),
  };
}

/** Only workers have it, so TypeScript's page types leave it out. */
interface SyncHandle {
  write(data: Uint8Array, options: { at: number }): number;
  truncate(size: number): void;
  getSize(): number;
  flush(): void;
  close(): void;
}

const CHUNK = 4 * 1024 * 1024;

const isMissing = (e: unknown) =>
  e instanceof DOMException && e.name === "NotFoundError";

const isFull = (e: unknown) =>
  e instanceof DOMException && e.name === "QuotaExceededError";

export function diskFiles(root: FileSystemDirectoryHandle): Files {
  const dir = (folder: FileFolder) =>
    root.getDirectoryHandle(folder, { create: true });

  async function remove(folder: FileFolder, name: string) {
    try {
      await (await dir(folder)).removeEntry(name);
    } catch (e) {
      if (!isMissing(e)) throw e;
    }
  }

  async function fill(handle: FileSystemFileHandle, data: Blob) {
    // Not createWritable: Safari got that one years later.
    const out = await (
      handle as unknown as { createSyncAccessHandle(): Promise<SyncHandle> }
    ).createSyncAccessHandle();
    try {
      out.truncate(0);
      for (let at = 0; at < data.size; at += CHUNK) {
        const piece = await data.slice(at, at + CHUNK).arrayBuffer();
        out.write(new Uint8Array(piece), { at });
      }
      out.flush();
      // A full disk can also show as a short write.
      if (out.getSize() !== data.size)
        throw new DOMException("short write", "QuotaExceededError");
    } finally {
      out.close();
    }
  }

  return {
    async read(folder, name) {
      try {
        return await (await (await dir(folder)).getFileHandle(name)).getFile();
      } catch (e) {
        if (isMissing(e)) return null;
        throw e;
      }
    },
    async write(folder, name, data) {
      const handle = await (
        await dir(folder)
      ).getFileHandle(name, { create: true });
      const failure = await fill(handle, data).then(
        () => null,
        (e: unknown) => e,
      );
      if (failure === null) return;
      await remove(folder, name);
      if (!isFull(failure)) throw failure;
      throw new Error(
        "There is no room left for it in this browser. Remove some books or free some disk space.",
      );
    },
    remove,
    async names(folder) {
      const names: string[] = [];
      const handle = (await dir(folder)) as FileSystemDirectoryHandle & {
        keys(): AsyncIterable<string>;
      };
      for await (const name of handle.keys()) names.push(name);
      return names;
    },
  };
}
