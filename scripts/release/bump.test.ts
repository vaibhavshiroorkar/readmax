import { describe, expect, it } from "vitest";
import {
  bumpCargo,
  bumpJson,
  bumpReadme,
  checkVersion,
  stampChangelog,
} from "./bump.ts";

describe("stampChangelog", () => {
  const log =
    "# Changelog\n\n## Unreleased\n\n- New thing\n\n## 0.4.14 (2026-12-13)\n\n- Old\n";
  it("moves Unreleased under the new version", () => {
    expect(stampChangelog(log, "0.4.15", "2026-12-14")).toBe(
      "# Changelog\n\n## Unreleased\n\n## 0.4.15 (2026-12-14)\n\n- New thing\n\n## 0.4.14 (2026-12-13)\n\n- Old\n",
    );
  });
  it("refuses an empty Unreleased section", () => {
    expect(() =>
      stampChangelog("## Unreleased\n\n## 0.1.0 (x)\n", "0.1.1", "d"),
    ).toThrow(/empty/);
  });
});

describe("version edits", () => {
  it("checks the version shape", () => {
    expect(() => checkVersion("v0.4.15")).toThrow();
    expect(checkVersion("0.4.15")).toBe("0.4.15");
  });
  it("bumps only the first JSON version", () => {
    expect(
      bumpJson('{"version": "0.4.14", "x": {"version": "1.0.0"}}', "0.4.15"),
    ).toBe('{"version": "0.4.15", "x": {"version": "1.0.0"}}');
  });
  it("bumps the package line in Cargo.toml, not a dependency", () => {
    const toml =
      '[package]\nversion = "0.4.14"\n[dependencies]\nfoo = { version = "0.4.14" }\n';
    expect(bumpCargo(toml, "0.4.15")).toContain('foo = { version = "0.4.14" }');
    expect(bumpCargo(toml, "0.4.15")).toContain('\nversion = "0.4.15"\n');
  });
  it("bumps every mention on README's Status line only", () => {
    const md =
      "See 0.4.14 notes\nStatus: v0.4.14. On Android, 0.4.14 is a test build.\n";
    expect(bumpReadme(md, "0.4.14", "0.4.15")).toBe(
      "See 0.4.14 notes\nStatus: v0.4.15. On Android, 0.4.15 is a test build.\n",
    );
  });

  it("leaves a README with no Status line alone", () => {
    const md = "# Readmax\nInstall Readmax_<version>_x64-setup.exe.\n";
    expect(bumpReadme(md, "0.4.39", "0.4.40")).toBe(md);
  });

  it("still refuses a Status line with another version", () => {
    expect(() => bumpReadme("Status: v0.4.38.\n", "0.4.39", "0.4.40")).toThrow(
      /does not mention 0.4.39/,
    );
  });
});
