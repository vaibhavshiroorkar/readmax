import { describe, expect, it } from "vitest";
import { refreshDue } from "./eink";
import { DEFAULT_SETTINGS, parseSettings } from "../settings/settings";

describe("refreshDue", () => {
  it("flashes on every Nth turn", () => {
    expect([1, 2, 3, 4, 5, 6].map((t) => refreshDue(t, 3))).toEqual([
      false,
      false,
      true,
      false,
      false,
      true,
    ]);
  });

  it("never flashes when off", () => {
    expect(refreshDue(10, 0)).toBe(false);
  });
});

describe("e-ink settings", () => {
  it("start off, with a refresh every 10 turns", () => {
    expect(DEFAULT_SETTINGS.eink).toBe(false);
    expect(DEFAULT_SETTINGS.refreshEvery).toBe(10);
  });

  it("keep only the offered refresh choices", () => {
    expect(parseSettings({ eink: true, refreshEvery: 5 })).toMatchObject({
      eink: true,
      refreshEvery: 5,
    });
    expect(parseSettings({ eink: "yes", refreshEvery: 7 })).toMatchObject({
      eink: false,
      refreshEvery: 10,
    });
  });

  it("accept the contrast theme", () => {
    expect(parseSettings({ theme: "contrast" }).theme).toBe("contrast");
  });
});
