// The book open in this tab, so that a reload opens it again. A new tab
// starts on the library.
const OPEN_KEY = "readmax.web.open";

export function keepOpenBook(hash: string | null): void {
  if (hash) sessionStorage.setItem(OPEN_KEY, hash);
  else sessionStorage.removeItem(OPEN_KEY);
}

/** Once: a book that will not open must not come back at each start. */
export function takeOpenBook(): string | null {
  const hash = sessionStorage.getItem(OPEN_KEY);
  sessionStorage.removeItem(OPEN_KEY);
  return hash;
}
