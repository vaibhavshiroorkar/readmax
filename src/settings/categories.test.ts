import { describe, expect, it } from "vitest";
import { abilitiesOf } from "../platform/abilities";
import { CATEGORIES, listedCategories } from "./categories";

const labels = (android: boolean, group: "reading" | "app") =>
  listedCategories(android)
    .filter((c) => c.group === group)
    .map((c) => c.label);

describe("the Settings list", () => {
  it("puts the reading pages first, then the library and the app", () => {
    expect(labels(false, "reading")).toEqual(["Text", "Colours", "Pages"]);
    expect(labels(false, "app")).toEqual([
      "Folders",
      "Library problems",
      "Window",
      "Share my library",
      "About",
    ]);
  });

  it("leaves the PC-only pages and Account off the phone's list", () => {
    expect(labels(true, "app")).toEqual([
      "Folders",
      "Library problems",
      "About",
    ]);
    expect(listedCategories(false).some((c) => c.id === "account")).toBe(false);
  });

  it("shows a browser only the pages that work there", () => {
    const shown = listedCategories(false, abilitiesOf("web"));
    expect(shown.map((c) => c.label)).toEqual([
      "Text",
      "Colours",
      "Pages",
      "Library problems",
      "About",
    ]);
  });

  it("keeps each hint short", () => {
    for (const c of CATEGORIES) expect(c.hint.length).toBeLessThanOrEqual(30);
  });
});
