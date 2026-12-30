// The worker that has the library. The page asks through client.ts.
import init, { Library } from "readmax-core";
import { logFailure } from "../util/log";
import type { CoreLibrary, Pick, PickedFile } from "./core";
import { diskFiles, memoryFiles, type Files } from "./files";
import { LibraryService } from "./service";

/** Only workers have it, so TypeScript's page types leave it out. */
declare const FileReaderSync: new () => {
  readAsArrayBuffer(blob: Blob): ArrayBuffer;
};

export interface Question {
  id: number;
  command: string;
  args?: Record<string, unknown>;
}

export type Reply =
  | { ready: "browser" | "memory" }
  | { failed: string }
  | { id: number; value: unknown }
  | { id: number; error: string };

/** How long another tab may take to close the database after it let go. */
const PATIENCE_MS = 5_000;

const reader = new FileReaderSync();
const pick: Pick = (file, name, mtime) => {
  const picked: PickedFile = {
    name,
    size: file.size,
    mtime,
    read: (start, end) =>
      new Uint8Array(reader.readAsArrayBuffer(file.slice(start, end))),
  };
  return Promise.resolve(picked);
};

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** The browser's disk space for this site, or null where it gives none (a
 *  private window in Firefox or Safari). */
async function ownDisk(): Promise<FileSystemDirectoryHandle | null> {
  if (
    typeof FileSystemFileHandle === "undefined" ||
    !("createSyncAccessHandle" in FileSystemFileHandle.prototype)
  )
    return null;
  try {
    return await navigator.storage.getDirectory();
  } catch (e) {
    console.warn(`Books last until this tab closes: ${message(e)}`);
    return null;
  }
}

async function openKept(): Promise<CoreLibrary> {
  const until = Date.now() + PATIENCE_MS;
  for (;;) {
    try {
      return await Library.open(Date.now());
    } catch (e) {
      if (Date.now() > until) throw e;
      await new Promise((done) => setTimeout(done, 200));
    }
  }
}

async function start(): Promise<LibraryService> {
  await init({
    module_or_path: new URL("./pkg/readmax_web_bg.wasm", import.meta.url),
  });
  const root = await ownDisk();
  let files: Files;
  let core: CoreLibrary;
  if (root) {
    core = await openKept();
    files = diskFiles(
      await root.getDirectoryHandle("readmax", { create: true }),
    );
  } else {
    core = Library.open_in_memory(Date.now());
    files = memoryFiles();
  }
  const service = new LibraryService(core, files, pick);
  say({ ready: root ? "browser" : "memory" });
  service.tidy().catch((e: unknown) => logFailure("TIDY_FAILED", e));
  return service;
}

function say(reply: Reply, transfer: Transferable[] = []) {
  self.postMessage(reply, { transfer });
}

const started = start();
started.catch((e: unknown) => say({ failed: message(e) }));

self.onmessage = async ({ data }: MessageEvent<Question>) => {
  const { id, command, args } = data;
  try {
    const value = await (await started).answer(command, args);
    say({ id, value }, value instanceof ArrayBuffer ? [value] : []);
  } catch (e) {
    say({ id, error: message(e) });
  }
};
