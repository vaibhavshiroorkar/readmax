import { describe, expect, it } from "vitest";
import { parseApkRelease } from "../../src/update/apk.ts";
import {
  OLD_RELEASE_REPO,
  assetUrl,
  buildApkManifest,
  buildManifest,
  changelogSection,
  parseTag,
} from "./manifest.ts";

const CHANGELOG = `# Changelog

## Unreleased

## 0.3.1 (2026-12-11)

- Updates itself.

## 0.3.0 (2026-12-10)

- Reader.
`;

describe("release manifest", () => {
  it("parses version tags and rejects others", () => {
    expect(parseTag("v0.3.1")).toBe("0.3.1");
    expect(() => parseTag("0.3.1")).toThrow();
    expect(() => parseTag("v0.3")).toThrow();
  });

  it("takes one changelog section, without the next one", () => {
    expect(changelogSection(CHANGELOG, "0.3.1")).toBe("- Updates itself.");
    expect(changelogSection(CHANGELOG, "0.3.0")).toBe("- Reader.");
    expect(() => changelogSection(CHANGELOG, "0.9.9")).toThrow();
  });

  it("builds the updater manifest Tauri expects", () => {
    const url = assetUrl("v0.3.1", "ReadMax_0.3.1_x64-setup.exe");
    const m = buildManifest({
      version: "0.3.1",
      notes: "- Updates itself.",
      pubDate: new Date("2026-12-11T00:00:00Z"),
      windows: { url, signature: "sig-text\n" },
    });
    expect(m.pub_date).toBe("2026-12-11T00:00:00.000Z");
    expect(m.platforms["windows-x86_64"]).toEqual({
      signature: "sig-text",
      url: "https://github.com/vaibhavshiroorkar/readmax/releases/download/v0.3.1/ReadMax_0.3.1_x64-setup.exe",
    });
  });

  it("writes android.json in the form the app reads", () => {
    const url = assetUrl("v0.4.11", "Readmax_0.4.11_arm64.apk");
    const text = JSON.stringify(
      buildApkManifest({ version: "0.4.11", notes: "- New.", url }),
    );
    expect(parseApkRelease(text)).toEqual({
      version: "0.4.11",
      notes: "- New.",
      url,
    });
  });

  it("links the bridge copy to readmax-releases, which the app now refuses", () => {
    const url = assetUrl(
      "v0.4.36",
      "Readmax_0.4.36_arm64.apk",
      OLD_RELEASE_REPO,
    );
    expect(url).toBe(
      "https://github.com/vaibhavshiroorkar/readmax-releases/releases/download/v0.4.36/Readmax_0.4.36_arm64.apk",
    );
    const text = JSON.stringify(
      buildApkManifest({ version: "0.4.36", notes: "", url }),
    );
    expect(() => parseApkRelease(text)).toThrow(/not a Readmax release/);
  });
});
