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
  createdTime: string;
  appProperties?: { hash?: string };
}

/** The Readmax folder's id, made the first time. */
export async function ensureFolder(
  token: string,
  allowCreate: boolean,
  storage: Pick<Storage, "getItem" | "setItem"> = localStorage,
): Promise<string | null> {
  const known = storage.getItem(FOLDER_KEY);
  if (known) {
    try {
      const r = await call(
        token,
        `${FILES}/${encodeURIComponent(known)}?fields=id,trashed`,
      );
      const f = (await r.json()) as { trashed?: boolean };
      if (!f.trashed) return known;
    } catch (e) {
      if (!(e instanceof DriveError && e.status === 404)) throw e;
      console.warn("BOOKSYNC the Readmax folder is gone:", e);
    }
  }
  const query = new URLSearchParams({
    q: `name = 'Readmax' and mimeType = '${FOLDER_MIME}' and trashed = false and 'root' in parents`,
    fields: "files(id)",
  });
  const found = (await (await call(token, `${FILES}?${query}`)).json()) as {
    files?: { id: string }[];
  };
  let id = found.files?.[0]?.id;
  if (!id && !allowCreate) return null;
  if (!id) {
    const r = await call(token, `${FILES}?fields=id`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Readmax",
        mimeType: FOLDER_MIME,
        description: FOLDER_NOTE,
      }),
    });
    id = ((await r.json()) as { id: string }).id;
  }
  storage.setItem(FOLDER_KEY, id);
  return id;
}

/** Every book copy in the folder, trashed ones too: a trashed copy is how
 *  a delete in Drive shows. */
export async function listBooks(
  token: string,
  folder: string,
): Promise<DriveBook[]> {
  const books: DriveBook[] = [];
  let page: string | undefined;
  do {
    const query = new URLSearchParams({
      q: `'${folder}' in parents`,
      fields:
        "nextPageToken,files(id,name,size,md5Checksum,trashed,createdTime,appProperties)",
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
      books.push({
        id: f.id,
        hash,
        name: f.name,
        size: Number(f.size ?? 0),
        md5: f.md5Checksum ?? "",
        trashed: f.trashed ?? false,
        createdTime: f.createdTime,
      });
    }
    page = r.nextPageToken;
  } while (page);
  return books;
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
