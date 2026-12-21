// Book bytes in IndexedDB: localStorage holds a few megabytes at most, and a
// PDF or a comic is often larger.
import type { BookStore } from "./backend";

const DB = "readmax-web";
const STORE = "books";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB failed"));
  });
}

let db: Promise<IDBDatabase> | null = null;

function run<T>(
  mode: IDBTransactionMode,
  act: (store: IDBObjectStore) => IDBRequest,
): Promise<T> {
  db ??= open();
  return db.then(
    (d) =>
      new Promise<T>((resolve, reject) => {
        const req = act(d.transaction(STORE, mode).objectStore(STORE));
        req.onsuccess = () => resolve(req.result as T);
        req.onerror = () => reject(req.error ?? new Error("IndexedDB failed"));
      }),
  );
}

export const indexedDbBooks: BookStore = {
  get: (hash) => run("readonly", (s) => s.get(hash)),
  put: (hash, bytes) => run("readwrite", (s) => s.put(bytes, hash)),
  delete: (hash) => run("readwrite", (s) => s.delete(hash)),
};
