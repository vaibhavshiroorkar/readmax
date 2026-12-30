// One tab at a time has the library: two would each write their own copy of
// the database over the other's.
import { logFailure } from "../util/log";

const LIBRARY = "readmax-library";
/** Longest a tab waits for the other one to save and let go. */
const PATIENCE_MS = 10_000;

export class LibraryTab {
  private readonly channel: BroadcastChannel;
  private letGo: (() => void) | null = null;

  /** `onAsked` saves and closes the library, because another tab wants it.
   *  If it fails, this tab keeps the library. */
  constructor(
    private readonly onAsked: () => Promise<void>,
    private readonly name = LIBRARY,
    private readonly patience = PATIENCE_MS,
  ) {
    this.channel = new BroadcastChannel(name);
    this.channel.onmessage = () => void this.asked();
  }

  /** Takes the library if no other tab has it. */
  async hold(): Promise<"held" | "elsewhere"> {
    const held = await this.request({ ifAvailable: true });
    return held ? "held" : "elsewhere";
  }

  /** Asks the tab that has the library for it, and waits. */
  async takeOver(): Promise<void> {
    const signal = AbortSignal.timeout(this.patience);
    const held = this.request({ signal });
    this.channel.postMessage("asked");
    const failure = await held.then(
      () => null,
      (e: unknown) => e,
    );
    if (failure === null) return;
    logFailure("TAB_TAKEOVER_FAILED", failure);
    if (!signal.aborted) throw failure;
    throw new Error(
      "The other tab did not let go of your library. Close the other tab, then try again.",
    );
  }

  close(): void {
    this.channel.close();
    this.release();
  }

  private async asked(): Promise<void> {
    if (!this.letGo) return;
    try {
      await this.onAsked();
    } catch (e) {
      logFailure("TAB_HANDOVER_FAILED", e);
      return;
    }
    this.release();
  }

  private release(): void {
    this.letGo?.();
    this.letGo = null;
  }

  /** Resolves once the lock is held (true) or refused (false). The lock
   *  itself lasts until `release`. */
  private request(options: LockOptions): Promise<boolean> {
    return new Promise((resolve, reject) => {
      navigator.locks
        .request(this.name, options, (lock) => {
          resolve(lock !== null);
          if (!lock) return;
          return new Promise<void>((done) => (this.letGo = done));
        })
        .catch(reject);
    });
  }
}
