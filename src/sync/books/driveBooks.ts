// The Readmax folder in the user's My Drive, through the drive.file scope:
// Readmax sees only the files it made there. Book bytes move in Rust or
// Kotlin; the page only lists, trashes and asks about space.
import { call, DriveError } from "../drive";
import type { DriveBook } from "./plan";

const FILES = "https://www.googleapis.com/drive/v3/files";
const ABOUT = "https://www.googleapis.com/drive/v3/about?fields=storageQuota";
const FOLDER_MIME = "application/vnd.google-apps.folder";
const FOLDER_KEY = "readmax.books.folder";
export const BOOKS_SCOPE = "https://www.googleapis.com/auth/drive.file";

/** Said in Drive, on the folder: the drive.file scope cannot see books the
 *  user drops in there by hand. */
const FOLDER_NOTE =
  "Readmax keeps copies of your books here, so they are on all your devices. Add books in Readmax: Readmax cannot see files you put here yourself.";

interface Listed {
  id: string;
  name: string;
  size?: string;
  md5Checksum?: string;
  trashed?: boolean;
  explicitlyTrashed?: boolean;
  createdTime: string;
  appProperties?: { hash?: string };
  parents?: string[];
}

interface Folder {
  id: string;
  createdTime: string;
}

/** Every Readmax folder in the account, the oldest first. The search shows
 *  only what Readmax made, and it makes no other kind of folder, so neither
 *  the name nor the place matters: the user may have changed both. */
async function findFolders(token: string): Promise<Folder[]> {
  const query = new URLSearchParams({
    q: `mimeType = '${FOLDER_MIME}' and trashed = false`,
    fields: "files(id,createdTime)",
    pageSize: "1000",
  });
  const r = (await (await call(token, `${FILES}?${query}`)).json()) as {
    files?: Folder[];
  };
  return r.files ?? [];
}

/** Drive shows Readmax no such file: it is gone, or Google took Readmax's
 *  access to it away. */
function notVisible(e: unknown): boolean {
  return (
    e instanceof DriveError &&
    (e.status === 404 || e.reason === "appNotAuthorizedToFile")
  );
}

/** The folder this device used last, unless it is trashed or not visible. */
async function knownFolder(token: string, id: string): Promise<Folder | null> {
  try {
    const r = await call(
      token,
      `${FILES}/${encodeURIComponent(id)}?fields=id,createdTime,trashed`,
    );
    const f = (await r.json()) as Folder & { trashed?: boolean };
    return f.trashed ? null : f;
  } catch (e) {
    if (!notVisible(e)) throw e;
    console.warn("BOOKSYNC Drive does not show the Readmax folder:", e);
    return null;
  }
}

async function makeFolder(token: string): Promise<string> {
  const r = await call(token, `${FILES}?fields=id`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Readmax",
      mimeType: FOLDER_MIME,
      description: FOLDER_NOTE,
    }),
  });
  return ((await r.json()) as { id: string }).id;
}

/** The ids of the Readmax folders. New books go to the first, the oldest,
 *  so that every device picks the same one. Empty: there is none, and none
 *  may be made. */
export async function readmaxFolders(
  token: string,
  allowCreate: boolean,
  storage: Pick<Storage, "getItem" | "setItem"> = localStorage,
): Promise<string[]> {
  const folders = await findFolders(token);
  const last = storage.getItem(FOLDER_KEY);
  // Drive's search can miss a folder made a moment ago.
  if (last && !folders.some((f) => f.id === last)) {
    const known = await knownFolder(token, last);
    if (known) folders.push(known);
  }
  const ids = folders
    .sort(
      (a, b) =>
        a.createdTime.localeCompare(b.createdTime) || a.id.localeCompare(b.id),
    )
    .map((f) => f.id);
  if (!ids.length && allowCreate) ids.push(await makeFolder(token));
  if (ids.length) storage.setItem(FOLDER_KEY, ids[0]);
  return ids;
}

/** Every book copy Readmax put in this Drive, wherever the user moved it:
 *  drive.file shows Readmax only what it made, and `hash` marks the books.
 *  Trashed ones too: a trashed copy is how a delete in Drive shows. */
export async function listBooks(
  token: string,
  folders: string[],
): Promise<DriveBook[]> {
  const books: DriveBook[] = [];
  let page: string | undefined;
  do {
    const query = new URLSearchParams({
      q: `mimeType != '${FOLDER_MIME}'`,
      fields:
        "nextPageToken,files(id,name,size,md5Checksum,trashed,explicitlyTrashed,createdTime,appProperties,parents)",
      pageSize: "1000",
    });
    if (page) query.set("pageToken", page);
    const r = (await (await call(token, `${FILES}?${query}`)).json()) as {
      files?: Listed[];
      nextPageToken?: string;
    };
    for (const f of r.files ?? []) {
      const hash = f.appProperties?.hash;
      if (!hash) continue;
      const folder = f.parents?.find((p) => folders.includes(p)) ?? null;
      if (f.trashed && f.explicitlyTrashed === false) {
        // It went to the trash with a folder: no book was deleted, but it
        // would look so. Left out, it counts as missing.
        if (!folder) continue;
        // The Readmax folder, just after it was found: nothing may upload
        // into it.
        throw new Error(
          "The Readmax folder in your Drive was just put in the trash. Readmax tries again soon.",
        );
      }
      books.push({
        id: f.id,
        hash,
        name: f.name,
        size: Number(f.size ?? 0),
        md5: f.md5Checksum ?? "",
        trashed: f.trashed ?? false,
        createdTime: f.createdTime,
        folder,
      });
    }
    page = r.nextPageToken;
  } while (page);
  return books;
}

/** Every book copy in the account, for a look before anything is synced:
 *  makes no folder and stores nothing. */
export async function booksInAccount(token: string): Promise<DriveBook[]> {
  const nowhere = { getItem: () => null, setItem: () => {} };
  try {
    return await listBooks(token, await readmaxFolders(token, false, nowhere));
  } catch (e) {
    // Without the permission for books, none were ever put there.
    if (e instanceof DriveError && /insufficient/i.test(e.reason ?? ""))
      return [];
    throw e;
  }
}

/** To Drive's trash, where the user can restore it for 30 days. */
export async function trash(token: string, id: string): Promise<void> {
  try {
    await call(token, `${FILES}/${encodeURIComponent(id)}?fields=id`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ trashed: true }),
    });
  } catch (e) {
    // Already gone for good: nothing left to trash.
    if (e instanceof DriveError && e.status === 404) return;
    throw e;
  }
}

/** Free bytes in the account (Drive, Gmail and Photos together), or null
 *  when Google does not say: an unlimited plan, or an error. */
export async function freeSpace(token: string): Promise<number | null> {
  try {
    const r = await call(token, ABOUT);
    const q = (
      (await r.json()) as {
        storageQuota?: { limit?: string; usage?: string };
      }
    ).storageQuota;
    if (!q?.limit) return null;
    return Number(q.limit) - Number(q.usage ?? 0);
  } catch (e) {
    console.warn("BOOKSYNC could not read the Drive space:", e);
    return null;
  }
}
