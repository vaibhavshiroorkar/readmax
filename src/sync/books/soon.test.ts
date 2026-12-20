import { afterEach, describe, expect, it, vi } from "vitest";
import { coalesce } from "./soon";

describe("coalesce", () => {
  afterEach(() => vi.useRealTimers());

  it("runs once, after the last call of a burst", () => {
    vi.useFakeTimers();
    const run = vi.fn();
    const soon = coalesce(run, 3000);
    soon();
    vi.advanceTimersByTime(2000);
    soon();
    vi.advanceTimersByTime(2999);
    expect(run).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("runs again for a later burst", () => {
    vi.useFakeTimers();
    const run = vi.fn();
    const soon = coalesce(run, 3000);
    soon();
    vi.advanceTimersByTime(3000);
    soon();
    vi.advanceTimersByTime(3000);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("flushes pending books once when the phone hides the app", () => {
    vi.useFakeTimers();
    const run = vi.fn();
    const soon = coalesce(run, 3000);
    soon.flush();
    expect(run).not.toHaveBeenCalled();
    soon();
    soon.flush();
    soon.flush();
    vi.advanceTimersByTime(3000);
    expect(run).toHaveBeenCalledTimes(1);
  });
});
