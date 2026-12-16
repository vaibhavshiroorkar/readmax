// The Google account behind sync, from the page's side. Windows signs in
// through Rust (src-tauri/src/account), which keeps the refresh token in
// Credential Manager; Android signs in through Play services in the library
// plugin. Both hand the page an access token that lasts about an hour, and
// the page calls Drive with fetch (see DECISIONS.md, "Google sign-in").
import { invoke } from "@tauri-apps/api/core";
import { isAndroid } from "../ui/platform";

const ABOUT_URL =
  "https://www.googleapis.com/drive/v3/about?fields=user(emailAddress,displayName)";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";

interface AboutReply {
  user?: { emailAddress?: string; displayName?: string };
}

/** Who is signed in, as Drive's `about` call names them. */
export function accountName(reply: AboutReply | null): string | null {
  return reply?.user?.emailAddress ?? reply?.user?.displayName ?? null;
}

/** What a token is for. `books`: book sync, which also needs the Readmax
 *  folder in My Drive (drive.file). */
export interface TokenFor {
  books?: boolean;
}

/** An access token, or null when not signed in. Never shows a screen.
 *  Windows has one sign-in for both scopes; Android asks per call. */
export async function accessToken(want: TokenFor = {}): Promise<string | null> {
  if (isAndroid) {
    const { accessToken } = await invoke<{ accessToken: string | null }>(
      "plugin:library|google_authorize",
      { args: { interactive: false, books: want.books ?? false } },
    );
    return accessToken;
  }
  return invoke<string | null>("account_access_token");
}

/** Windows opens the browser and waits for it; Android shows Google's own
 *  account and consent screens. */
export async function signIn(want: TokenFor = {}): Promise<void> {
  const books = want.books ?? false;
  if (isAndroid) {
    await invoke("plugin:library|google_authorize", {
      args: { interactive: true, books },
    });
    return;
  }
  await invoke("account_sign_in", { books });
}

/** Windows only: stop waiting for the browser. */
export function cancelSignIn(): Promise<void> {
  return invoke("account_cancel_sign_in");
}

/** Signs out and asks Google to cancel Readmax's access. Returns false when
 *  Google could not be reached; this device is signed out either way. */
export async function signOut(): Promise<boolean> {
  if (!isAndroid) return invoke<boolean>("account_sign_out");
  const token = await accessToken();
  if (!token) return true;
  let revoked = false;
  try {
    const r = await fetch(REVOKE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token }),
    });
    revoked = r.ok;
    if (!r.ok) console.warn(`Sign-out: Google answered HTTP ${r.status}`);
  } catch (e) {
    console.warn("Sign-out: could not reach Google to cancel access", e);
  }
  await invoke("plugin:library|google_clear_token", { args: { token } });
  return revoked;
}

/** The signed-in account's email, or null if Drive does not say. */
export async function whoAmI(token: string): Promise<string | null> {
  const r = await fetch(ABOUT_URL, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!r.ok) {
    console.warn(`Account name: Drive answered HTTP ${r.status}`);
    return null;
  }
  return accountName((await r.json()) as AboutReply);
}
