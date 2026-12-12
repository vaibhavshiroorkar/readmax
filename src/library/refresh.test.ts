import { describe, expect, it, vi } from "vitest";
import { waitForScans } from "./refresh";
import { pullOffset, pullReleases, PULL_TRIGGER } from "../ui/pull";

type Listener = (folderId: number) => void;

function fakeEvents() {
  let listener: Listener | null = null;
  return {
    subscribe: (cb: Listener) => {
      listener = cb;
      return () => (listener = null);
    },
    emit: (id: number) => listener?.(id),
    get listening() {
      return listener !== null;
    },
  };
}

describe("waitForScans", () => {
  it("ends once every folder has reported", async () => {
    const events = fakeEvents();
    const done = waitForScans([1, 2], events.subscribe, 10_000);
    events.emit(1);
    events.emit(0); // books opened on their own: not a folder
    events.emit(2);
    await expect(done).resolves.toBe("done");
    expect(events.listening).toBe(false);
  });

  it("ends at once with no folders", async () => {
    const events = fakeEvents();
    await expect(waitForScans([], events.subscribe, 10_000)).resolves.toBe(
      "done",
    );
  });

  it("gives up after the time limit", async () => {
    vi.useFakeTimers();
    const events = fakeEvents();
    const done = waitForScans([1], events.subscribe, 5_000);
    vi.advanceTimersByTime(5_000);
    await expect(done).resolves.toBe("timeout");
    expect(events.listening).toBe(false);
    vi.useRealTimers();
  });
});

describe("pull", () => {
  it("moves half the finger's distance, up to a limit", () => {
    expect(pullOffset(-20)).toBe(0);
    expect(pullOffset(40)).toBe(20);
    expect(pullOffset(10_000)).toBeLessThan(200);
  });

  it("refreshes only past the trigger", () => {
    expect(pullReleases(PULL_TRIGGER - 1)).toBe(false);
    expect(pullReleases(PULL_TRIGGER)).toBe(true);
  });
});
