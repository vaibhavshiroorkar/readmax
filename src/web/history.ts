// The browser's Back button closes the newest open layer (a sheet, a book),
// as Android's does in the app (ui/back.ts). Each open layer has one entry in
// the tab's history, or one for each of its levels, so Back never leaves
// Readmax while something is open. An entry added after Back would not do:
// Chrome's Back skips entries that a page adds without a tap.
const KEY = "readmaxLayers";
/** Time for the page to close a layer after Back. */
const CLOSING_MS = 30;
/** Time for the page to open again what was open before a reload. */
const START_MS = 2000;
/** A step back that never arrives must not stop everything after it. */
const STEP_MS = 500;

const entries = () =>
  Number((history.state as Record<string, unknown> | null)?.[KEY] ?? 0);

export class LayerHistory {
  private open = 0;
  private arrived: (() => void) | null = null;
  private matching = false;

  /** `press` closes the newest layer, as Android's back button does. */
  constructor(
    private readonly press: () => void,
    startMs = START_MS,
  ) {
    // The entries are layers, not pages: going back must not scroll.
    history.scrollRestoration = "manual";
    addEventListener("popstate", this.onPop);
    // Entries from before a reload, whose layers did not come back.
    if (entries()) this.matchSoon(startMs);
  }

  opened(steps = 1): void {
    this.open += steps;
    this.matchSoon(0);
  }

  closed(steps = 1): void {
    this.open -= steps;
    this.matchSoon(0);
  }

  stop(): void {
    removeEventListener("popstate", this.onPop);
  }

  private readonly onPop = () => {
    if (this.arrived) return this.arrived();
    if (entries() < this.open) this.press();
    this.matchSoon(CLOSING_MS);
  };

  /** Later, not at once: one sheet often closes as the next one opens, and
   *  then the entry that is there already will do. */
  private matchSoon(delay: number) {
    setTimeout(() => void this.match(), delay);
  }

  private async match(): Promise<void> {
    if (this.matching) return;
    this.matching = true;
    for (let more = this.open - entries(); more; more = this.open - entries()) {
      if (more > 0) this.write("pushState", entries() + 1);
      else if (!(await this.stepBack(more))) this.write("replaceState", 0);
    }
    this.matching = false;
  }

  private write(how: "pushState" | "replaceState", layers: number) {
    const state = { ...(history.state as object | null) } as Record<
      string,
      unknown
    >;
    if (layers) state[KEY] = layers;
    else delete state[KEY];
    history[how](state, "");
  }

  private stepBack(steps: number): Promise<boolean> {
    return new Promise((resolve) => {
      const done = (arrived: boolean) => {
        clearTimeout(timer);
        this.arrived = null;
        resolve(arrived);
      };
      const timer = setTimeout(() => done(false), STEP_MS);
      this.arrived = () => done(true);
      history.go(steps);
    });
  }
}
