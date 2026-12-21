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
/** Android: the account in use, by email. Play services keeps a grant per
 *  Google account, and more than one may stand after a switch, so calls name
 *  theirs. Unset: never chosen here, Play services decides. Empty: signed
 *  out, so another account's grant is not picked up by itself. */
const ACCOUNT_KEY = "readmax.account.email";
const SIGNED_OUT = "";

function rememberedAccount(): string | null {
  return localStorage.getItem(ACCOUNT_KEY);
}

function rememberAccount(email: string) {
  localStorage.setItem(ACCOUNT_KEY, email);
}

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
    if (rememberedAccount() === SIGNED_OUT) return null;
    const { accessToken } = await invoke<{ accessToken: string | null }>(
      "plugin:library|google_authorize",
      {
        args: {
          interactive: false,
          books: want.books ?? false,
          account: rememberedAccount(),
        },
      },
    );
    return accessToken;
  }
  return invoke<string | null>("account_access_token");
}

/** Android's account picker, then Google's consent screen if needed. */
async function pickOnAndroid(books: boolean) {
  const { account } = await invoke<{ account: string | null }>(
    "plugin:library|google_choose_account",
  );
  if (!account) throw new Error("Sign-in cancelled.");
  const { accessToken: token } = await invoke<{ accessToken: string | null }>(
    "plugin:library|google_authorize",
    { args: { interactive: true, books, account } },
  );
  if (!token) throw new Error("Google returned no access token. Try again.");
  return { account, token };
}

/** Windows opens the browser and waits for it; Android shows Google's own
 *  account and consent screens. `pick`: a fresh sign-in, for any account;
 *  without it, more permission for the one in use. */
export async function signIn(
  want: TokenFor & { pick?: boolean } = {},
): Promise<void> {
  const books = want.books ?? false;
  if (isAndroid) {
    const account = rememberedAccount();
    if (account === SIGNED_OUT || (want.pick && account !== null)) {
      rememberAccount((await pickOnAndroid(books)).account);
      return;
    }
    await invoke("plugin:library|google_authorize", {
      args: { interactive: true, books, account },
    });
    return;
  }
  await invoke("account_sign_in", { books });
}

/** Windows only: stop waiting for the browser. */
export function cancelSignIn(): Promise<void> {
  return invoke("account_cancel_sign_in");
}

/** Asks Google to cancel a token, and Play services to forget it. Returns
 *  false when Google could not be reached. */
async function revokeOnAndroid(token: string): Promise<boolean> {
  let revoked = false;
  try {
    const r = await fetch(REVOKE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token }),
    });
    revoked = r.ok;
    if (!r.ok) console.warn(`Revoke: Google answered HTTP ${r.status}`);
  } catch (e) {
    console.warn("Revoke: could not reach Google to cancel access", e);
  }
  await invoke("plugin:library|google_clear_token", { args: { token } });
  return revoked;
}

/** Signs out and asks Google to cancel Readmax's access. Returns false when
 *  Google could not be reached; this device is signed out either way. */
export async function signOut(): Promise<boolean> {
  if (!isAndroid) return invoke<boolean>("account_sign_out");
  const token = await accessToken();
  rememberAccount(SIGNED_OUT);
  if (!token) return true;
  return revokeOnAndroid(token);
}

/** Android: the account being signed in for a switch, not yet in use. */
let held: string | null = null;

/** Shows Google's account picker and signs the chosen account in, held
 *  apart: every other call keeps using the account in use (`current`, its
 *  email). Returns the chosen account's access token. Book sync's folder is
 *  asked for too, as at first sign-in.
 *
 *  Neither commit nor cancel revokes anything: Google may end a revoked
 *  account's access on every device, and the user's others can still be
 *  syncing with it. */
export async function beginSwitch(current: string | null): Promise<string> {
  if (!isAndroid) return invoke<string>("account_switch_begin");
  if (!current) throw new Error("Google did not say which account is in use.");
  // Pin the account in use before another one is granted.
  if (!rememberedAccount()) rememberAccount(current);
  const { account, token } = await pickOnAndroid(true);
  held = account;
  return token;
}

/** Makes the held account the one in use. */
export async function commitSwitch(): Promise<void> {
  if (!isAndroid) return invoke("account_switch_commit");
  if (!held) throw new Error("No account is waiting to be switched to.");
  rememberAccount(held);
  held = null;
}

/** Drops the held account; the account in use stays as it was. */
export async function cancelSwitch(): Promise<void> {
  if (!isAndroid) return invoke("account_switch_cancel");
  held = null;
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
