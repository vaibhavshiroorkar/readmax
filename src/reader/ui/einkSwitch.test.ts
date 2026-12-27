// @vitest-environment jsdom
// Turning e-ink mode off must not look like a refresh: no opening animation
// plays again, and the book is not laid out again.
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FoliateView } from "../engine/foliate";
import { setEinkScreen } from "../engine/eink";
import { DEFAULT_SETTINGS } from "../settings/settings";
import { applySettings } from "./readerStyle";

beforeEach(() => {
  window.matchMedia = vi.fn(() => ({ matches: false }) as MediaQueryList);
});

afterEach(() => {
  setEinkScreen(false);
  document.head.replaceChildren();
  document.body.replaceChildren();
});

describe("switching e-ink off", () => {
  // CSS plays an animation from the start whenever its name changes, so
  // "none" on e-ink replays every one of them on the way back.
  it("keeps the animations' names, with no time to run", () => {
    const style = document.createElement("style");
    style.textContent = readFileSync("src/App.css", "utf8");
    document.head.append(style);
    const reader = document.createElement("div");
    reader.className = "app-reader";
    document.body.append(reader);
    const name = () => getComputedStyle(reader).animationName;

    expect(name()).toBe("app-reader-in");
    setEinkScreen(true);
    expect(name()).toBe("app-reader-in");
    expect(getComputedStyle(reader).animationDuration).toBe("0s");
  });

  it("leaves the book's layout and styles alone", () => {
    const renderer = document.createElement("div");
    const setStyles = vi.fn();
    const view = {
      isFixedLayout: false,
      renderer: Object.assign(renderer, {
        setStyles,
        getContents: () => [],
      }),
    } as unknown as FoliateView;
    const on = { ...DEFAULT_SETTINGS, animate: true, eink: true };
    setEinkScreen(true);
    applySettings(view, on, []);
    expect(setStyles).toHaveBeenCalledTimes(1);
    expect(renderer.hasAttribute("animated")).toBe(false);

    const set = vi.spyOn(renderer, "setAttribute");
    setEinkScreen(false);
    applySettings(view, { ...on, eink: false }, []);
    expect(set.mock.calls).toEqual([["animated", ""]]);
    expect(setStyles).toHaveBeenCalledTimes(1);
  });

  it("still sends a setting that did change", () => {
    const setStyles = vi.fn();
    const renderer = document.createElement("div");
    const view = {
      isFixedLayout: false,
      renderer: Object.assign(renderer, {
        setStyles,
        getContents: () => [],
      }),
    } as unknown as FoliateView;
    applySettings(view, DEFAULT_SETTINGS, []);
    applySettings(view, { ...DEFAULT_SETTINGS, fontSize: 150, margin: 9 }, []);
    expect(setStyles).toHaveBeenCalledTimes(2);
    expect(renderer.getAttribute("gap")).toBe("9%");
  });
});
