// Where the web version kept the last five books before it had a library.
// Only carryOver.ts reads it now.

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

export const indexedDbBooks = {
  get: (hash: string) =>
    run<ArrayBuffer | undefined>("readonly", (s) => s.get(hash)),
  delete: (hash: string) => run<void>("readwrite", (s) => s.delete(hash)),
};
