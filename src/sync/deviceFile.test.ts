import { describe, expect, it } from "vitest";
import {
  buildDeviceFile,
  deviceLabel,
  deviceOf,
  fileName,
  isLargeJump,
  newestPositions,
  parseDeviceFile,
  type DeviceFile,
  type OwnPosition,
} from "./deviceFile";

function at(hash: string, fraction: number, updatedAt: number): OwnPosition {
  return {
    hash,
    locator: { kind: "page", index: fraction * 100, total: 100, fraction },
    updatedAt,
  };
}

function file(device: string, positions: OwnPosition[]): DeviceFile {
  return { version: 1, device, kind: "android", positions };
}

describe("device files", () => {
  it("round-trips through JSON", () => {
    const text = buildDeviceFile("pc", "windows", [at("a", 0.5, 10)]);
    expect(parseDeviceFile(text)).toEqual({
      version: 1,
      device: "pc",
      kind: "windows",
      positions: [at("a", 0.5, 10)],
    });
  });

  it("names files by device and ignores other files", () => {
    expect(deviceOf(fileName("abc"))).toBe("abc");
    expect(deviceOf("notes.json")).toBeNull();
    expect(deviceOf("positions-.json")).toBeNull();
  });

  it("refuses a file from a newer format instead of guessing", () => {
    expect(() =>
      parseDeviceFile(JSON.stringify({ version: 2, device: "x" })),
    ).toThrow(/version 2/);
  });

  it("drops a broken record and keeps the rest", () => {
    const text = JSON.stringify({
      version: 1,
      device: "x",
      kind: "android",
      positions: [at("a", 0.1, 1), { hash: "b", updatedAt: 2 }],
    });
    expect(parseDeviceFile(text).positions).toEqual([at("a", 0.1, 1)]);
  });
});

describe("newestPositions", () => {
  it("takes the newest page turn per book, not the furthest", () => {
    const merged = newestPositions(
      [
        file("phone", [at("a", 0.9, 100), at("b", 0.2, 50)]),
        file("tablet", [at("a", 0.3, 200)]),
      ],
      "pc",
    );
    expect(merged).toEqual([
      { ...at("a", 0.3, 200), device: "tablet" },
      { ...at("b", 0.2, 50), device: "phone" },
    ]);
  });

  it("skips this device's own file", () => {
    expect(newestPositions([file("pc", [at("a", 0.5, 1)])], "pc")).toEqual([]);
  });
});

describe("notices", () => {
  it("counts 2% of the book as a large jump", () => {
    expect(isLargeJump(0.1, 0.11)).toBe(false);
    expect(isLargeJump(0.5, 0.3)).toBe(true);
  });

  it("names the other device", () => {
    expect(deviceLabel("android", "windows")).toBe("your phone");
    expect(deviceLabel("windows", "android")).toBe("your PC");
    expect(deviceLabel("android", "android")).toBe("your other phone");
  });
});
