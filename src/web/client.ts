// The page's side of the library worker (worker.ts).
import { logFailure } from "../util/log";
import type { Question, Reply } from "./worker";

export interface LibraryClient {
  call<T>(command: string, args?: Record<string, unknown>): Promise<T>;
  /** "memory": this browser keeps nothing once the tab closes. */
  readonly kept: "browser" | "memory";
  /** Waits for what was asked, then closes the library. */
  close(): Promise<void>;
}

/** The part of a Worker this uses, so tests can stand in for one. */
export interface Port {
  postMessage(question: Question): void;
  terminate(): void;
  onmessage: ((e: MessageEvent<Reply>) => void) | null;
  onerror: ((e: ErrorEvent) => void) | null;
}

interface Waiting {
  resolve(value: unknown): void;
  reject(error: Error): void;
}

const libraryWorker = (): Port =>
  new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });

export function startLibrary(
  makeWorker: () => Port = libraryWorker,
): Promise<LibraryClient> {
  const worker = makeWorker();
  const waiting = new Map<number, Waiting>();
  let nextId = 0;
  let closed = false;
  let ready = false;

  function call<T>(command: string, args?: Record<string, unknown>) {
    if (closed)
      return Promise.reject<T>(
        new Error("Your library is open in another tab."),
      );
    return new Promise<T>((resolve, reject) => {
      const id = nextId++;
      waiting.set(id, { resolve: resolve as Waiting["resolve"], reject });
      worker.postMessage({ id, command, args });
    });
  }

  async function close() {
    if (closed) return;
    // Jobs run in turn, so this answer comes after all the others.
    const last = call("library_folders");
    closed = true;
    try {
      await last;
    } catch (e) {
      // A library that stopped working has nothing more to save.
      logFailure("LIBRARY_CLOSE_FAILED", e);
    }
    worker.terminate();
  }

  return new Promise((resolve, reject) => {
    const fail = (text: string) => {
      const error = new Error(text);
      if (!ready) worker.terminate();
      reject(error);
      for (const w of waiting.values()) w.reject(error);
      waiting.clear();
    };
    worker.onerror = (e) =>
      fail(e.message || "The library could not be started.");
    worker.onmessage = ({ data }) => {
      if ("ready" in data) {
        ready = true;
        return resolve({ call, close, kept: data.ready });
      }
      if ("failed" in data) return fail(data.failed);
      const asked = waiting.get(data.id);
      waiting.delete(data.id);
      if ("error" in data) asked?.reject(new Error(data.error));
      else asked?.resolve(data.value);
    };
  });
}
