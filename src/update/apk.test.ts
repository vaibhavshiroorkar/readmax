import { describe, expect, it } from "vitest";
import { isNewer, parseApkRelease } from "./apk";

const URL_OK =
  "https://github.com/vaibhavshiroorkar/readmax/releases/download/v0.4.11/Readmax_0.4.11_arm64.apk";

describe("parseApkRelease", () => {
  it("reads version, notes and the APK link", () => {
    const r = parseApkRelease(
      JSON.stringify({ version: "0.4.11", notes: "New", url: URL_OK }),
    );
    expect(r).toEqual({ version: "0.4.11", notes: "New", url: URL_OK });
  });

  it("refuses a link outside the releases repo", () => {
    const bad = JSON.stringify({
      version: "9.9.9",
      notes: "",
      url: "https://example.com/Readmax.apk",
    });
    expect(() => parseApkRelease(bad)).toThrow(/not a Readmax release/);
  });

  it("refuses the retired readmax-releases repo and lookalike names", () => {
    for (const repo of ["readmax-releases", "readmax-evil"]) {
      const bad = JSON.stringify({
        version: "9.9.9",
        notes: "",
        url: `https://github.com/vaibhavshiroorkar/${repo}/releases/download/v9.9.9/Readmax_9.9.9_arm64.apk`,
      });
      expect(() => parseApkRelease(bad)).toThrow(/not a Readmax release/);
    }
  });

  it("refuses a bad version or broken JSON", () => {
    expect(() =>
      parseApkRelease(
        JSON.stringify({ version: "next", notes: "", url: URL_OK }),
      ),
    ).toThrow(/version/);
    expect(() => parseApkRelease("<html>")).toThrow();
  });
});

describe("isNewer", () => {
  it("compares each part as a number", () => {
    expect(isNewer("0.4.11", "0.4.10")).toBe(true);
    expect(isNewer("0.4.10", "0.4.9")).toBe(true);
    expect(isNewer("0.5.0", "0.4.99")).toBe(true);
    expect(isNewer("0.4.10", "0.4.10")).toBe(false);
    expect(isNewer("0.4.9", "0.4.10")).toBe(false);
  });
});
