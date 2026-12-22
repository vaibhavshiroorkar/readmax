// The duplicates the user chose to keep ("Keep both"), so Library problems
// does not list them again. Syncs with the other settings (src/sync/prefs.ts).

export const KEPT_KEY = "readmax.keptDuplicates";

export function loadKept(
  store: Pick<Storage, "getItem"> = localStorage,
): string[] {
  try {
    const value: unknown = JSON.parse(store.getItem(KEPT_KEY) ?? "[]");
    return Array.isArray(value)
      ? value.filter((v): v is string => typeof v === "string")
      : [];
  } catch {
    return [];
  }
}

export function saveKept(
  keys: Iterable<string>,
  store: Pick<Storage, "setItem"> = localStorage,
): void {
  store.setItem(KEPT_KEY, JSON.stringify([...new Set(keys)].sort()));
}
