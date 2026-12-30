// The library of this tab: opens it, moves in what was kept before, and hands
// it to another tab that asks. WebShell.tsx shows where it stands.
import { logFailure } from "../util/log";
import { indexedDbBooks } from "./bookStore";
import { moveIn, type Ask } from "./carryOver";
import { startLibrary, type LibraryClient } from "./client";
import { LibraryTab } from "./tab";

export type Stage =
  | { kind: "starting" }
  /** `kept` "memory": nothing outlives this tab. */
  | { kind: "ready"; kept: LibraryClient["kept"]; notice: string | null }
  | { kind: "elsewhere"; error: string | null }
  | { kind: "failed"; message: string };

interface Needs {
  open: () => Promise<LibraryClient>;
  /** What the version without a library kept. Answers what went wrong. */
  moveIn: (ask: Ask, kept: LibraryClient["kept"]) => Promise<string | null>;
  name?: string;
}

export class Session {
  stage: Stage = { kind: "starting" };
  private readonly listeners = new Set<() => void>();
  private readonly tab: LibraryTab;
  private client: LibraryClient | null = null;
  private begun: Promise<void> | null = null;
  private opening: Promise<void> | null = null;

  constructor(private readonly needs: Needs) {
    this.tab = new LibraryTab(() => this.letGo(), needs.name);
  }

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  begin(): Promise<void> {
    this.begun ??= this.tab
      .hold()
      .then((held) =>
        held === "held"
          ? this.open()
          : this.show({ kind: "elsewhere", error: null }),
      );
    return this.begun;
  }

  /** "Use it here": the other tab saves and closes the library first. */
  async takeOver(): Promise<void> {
    this.show({ kind: "starting" });
    try {
      await this.tab.takeOver();
    } catch (e) {
      const error = logFailure("TAKE_OVER_FAILED", e);
      return this.show({ kind: "elsewhere", error });
    }
    await this.open();
  }

  call<T>(command: string, args?: Record<string, unknown>): Promise<T> {
    return this.client
      ? this.client.call<T>(command, args)
      : Promise.reject(new Error("Your library is open in another tab."));
  }

  private open(): Promise<void> {
    this.opening = this.openNow();
    return this.opening;
  }

  private async openNow(): Promise<void> {
    try {
      const client = await this.needs.open();
      const notice = await this.needs.moveIn(
        (command, args) => client.call(command, args),
        client.kept,
      );
      this.client = client;
      this.show({ kind: "ready", kept: client.kept, notice });
    } catch (e) {
      const message = logFailure("LIBRARY_OPEN_FAILED", e);
      this.show({ kind: "failed", message });
    }
  }

  /** The screens go first: a book that closes saves its place. */
  private async letGo(): Promise<void> {
    // Halfway open, it would go on using the library without the right to.
    await this.opening;
    this.show({ kind: "elsewhere", error: null });
    const client = this.client;
    this.client = null;
    await client?.close();
  }

  private show(stage: Stage) {
    this.stage = stage;
    for (const listener of this.listeners) listener();
  }
}

/** The one session of this page. */
export const session = new Session({
  open: startLibrary,
  moveIn: (ask, kept) =>
    moveIn(
      ask,
      {
        kv: localStorage,
        bytes: indexedDbBooks.get,
        drop: indexedDbBooks.delete,
      },
      kept,
    ),
});
