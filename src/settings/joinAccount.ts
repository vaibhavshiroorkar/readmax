// Signing in or moving to another account, wired to the app: every sync and
// upload stops first, and starts again only once the account is in use
// (sync/switchAccount.ts).
import { invoke } from "@tauri-apps/api/core";
import {
  accessToken,
  beginSwitch,
  cancelSwitch,
  commitSwitch,
  whoAmI,
} from "../account/google";
import { getPlaces, replacePlaces } from "../library/placesStore";
import { stopUploads } from "../sync/books/backgroundUploads";
import { bookSyncIdle, setBookSyncOn } from "../sync/books/bookSync";
import { booksInAccount } from "../sync/books/driveBooks";
import * as drive from "../sync/drive";
import { holdSync } from "../sync/hold";
import type { Choice, LocalLibrary } from "../sync/join";
import {
  accountSwitched,
  deviceId,
  localSettings,
  syncIdle,
  syncNow,
} from "../sync/sync";
import {
  switchAccount,
  type Question,
  type SwitchResult,
} from "../sync/switchAccount";

export type Choose = (question: Question) => Promise<Choice | null>;

async function localLibrary(): Promise<LocalLibrary> {
  const [lib, settings] = await Promise.all([
    invoke<Pick<LocalLibrary, "books" | "deleted">>("book_sync_library"),
    localSettings.snapshot(),
  ]);
  return { ...lib, ...settings, places: getPlaces() };
}

export async function joinAccount(on: {
  choose: Choose;
  /** The browser or the account picker is open, or closed again. */
  picking(open: boolean): void;
}): Promise<SwitchResult> {
  holdSync(true);
  let result: SwitchResult;
  try {
    // Runs already under way end with the account they began with.
    await Promise.all([syncIdle(), bookSyncIdle()]);
    // The next book sync gives the job its list back.
    await stopUploads();
    result = await switchAccount({
      store: drive,
      device: deviceId(),
      storage: localStorage,
      now: Date.now,
      oldToken: () => accessToken(),
      whoAmI,
      async begin(from) {
        on.picking(true);
        try {
          return await beginSwitch(from);
        } finally {
          on.picking(false);
        }
      },
      commit: commitSwitch,
      cancel: cancelSwitch,
      local: localLibrary,
      driveBooks: booksInAccount,
      setPlaces: replacePlaces,
      choose: on.choose,
    });
  } finally {
    holdSync(false);
  }
  if (result.kind === "joined" || result.kind === "resumed")
    // One Google screen covers both parts; both start on.
    setBookSyncOn(true);
  if (result.kind === "joined") accountSwitched();
  if (result.kind === "resumed") void syncNow();
  return result;
}

const MOVING: Record<Choice, (to: string) => string> = {
  combine: (to) =>
    `Combining your library with the one in ${to}. The Sync line shows how far it is.`,
  mine: (to) =>
    `Saving this device's library to ${to}. The Sync line shows how far it is.`,
  theirs: (to) =>
    `Bringing the library from ${to} here. The Sync line shows how far it is.`,
};

/** What the Account page says once an account was joined, or not. */
export function resultNote(r: SwitchResult): string | undefined {
  switch (r.kind) {
    case "joined":
      return r.why === "emptyAccount"
        ? `${r.to} was empty. Your library is being saved there.`
        : MOVING[r.choice](r.to);
    case "same":
      return "That is the account you already use.";
    case "resumed":
    case "cancelled":
      return undefined;
  }
}
