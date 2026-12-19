// The few Drive calls sync needs, all inside Readmax's hidden app-data
// folder (scope drive.appdata). The page calls Drive with fetch; the CSP in
// tauri.conf.json allows www.googleapis.com.
const FILES = "https://www.googleapis.com/drive/v3/files";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";

export interface DriveFile {
  id: string;
  name: string;
  modifiedTime: string;
}

/** Drive refused: `reason` is Drive's own word, like storageQuotaExceeded. */
export class DriveError extends Error {
  constructor(
    readonly status: number,
    readonly reason: string | null,
    message: string,
  ) {
    super(message);
    this.name = "DriveError";
  }
}

export async function call(token: string, url: string, init: RequestInit = {}) {
  const r = await fetch(url, {
    ...init,
    headers: { ...init.headers, Authorization: `Bearer ${token}` },
  });
  if (r.ok) return r;
  let reason: string | null = null;
  let message = `Google Drive answered HTTP ${r.status}`;
  try {
    const body = (await r.json()) as {
      error?: { message?: string; errors?: { reason?: string }[] };
    };
    reason = body.error?.errors?.[0]?.reason ?? null;
    if (body.error?.message) message += `: ${body.error.message}`;
  } catch {
    // Not JSON: the status says enough.
  }
  throw new DriveError(r.status, reason, message);
}

/** Every device's file, with the time Drive last changed it. `prefix`
 *  picks the kind: positions, or book sync's library lists. */
export async function listFiles(
  token: string,
  prefix = "positions-",
): Promise<DriveFile[]> {
  const query = new URLSearchParams({
    spaces: "appDataFolder",
    q: `name contains '${prefix}'`,
    fields: "files(id,name,modifiedTime)",
    pageSize: "1000",
  });
  const r = await call(token, `${FILES}?${query}`);
  return ((await r.json()) as { files?: DriveFile[] }).files ?? [];
}

/** Every file in the app-data folder, all kinds and devices: the one call
 *  behind the check for other devices' changes (watch.ts). */
export async function listAll(token: string): Promise<DriveFile[]> {
  const query = new URLSearchParams({
    spaces: "appDataFolder",
    fields: "files(id,name,modifiedTime)",
    pageSize: "1000",
  });
  const r = await call(token, `${FILES}?${query}`);
  return ((await r.json()) as { files?: DriveFile[] }).files ?? [];
}

export async function download(token: string, id: string): Promise<string> {
  const r = await call(token, `${FILES}/${encodeURIComponent(id)}?alt=media`);
  return r.text();
}

/** Creates a file in the app-data folder; returns its id. */
export async function create(
  token: string,
  name: string,
  body: string,
): Promise<string> {
  const boundary = `readmax-${crypto.randomUUID()}`;
  const metadata = JSON.stringify({ name, parents: ["appDataFolder"] });
  const multipart = [
    `--${boundary}`,
    "Content-Type: application/json; charset=UTF-8",
    "",
    metadata,
    `--${boundary}`,
    "Content-Type: application/json",
    "",
    body,
    `--${boundary}--`,
    "",
  ].join("\r\n");
  const r = await call(token, `${UPLOAD}?uploadType=multipart&fields=id`, {
    method: "POST",
    headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
    body: multipart,
  });
  return ((await r.json()) as { id: string }).id;
}

export async function update(
  token: string,
  id: string,
  body: string,
): Promise<void> {
  await call(
    token,
    `${UPLOAD}/${encodeURIComponent(id)}?uploadType=media&fields=id`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body,
    },
  );
}
