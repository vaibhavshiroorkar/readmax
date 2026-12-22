import { describe, expect, it } from "vitest";
import { memoryStorage } from "../util/memoryStorage";
import { loadPart, savePart } from "./part";
import { addSite } from "./sites";

describe("the part of Internet open last", () => {
  it("is Catalogs at first, as no site is saved", () => {
    expect(loadPart(memoryStorage())).toBe("catalogs");
  });

  it("is Websites at first for someone who saved a site", () => {
    const store = memoryStorage();
    addSite(store, "example.org", "");
    expect(loadPart(store)).toBe("sites");
  });

  it("is remembered", () => {
    const store = memoryStorage();
    savePart(store, "sites");
    expect(loadPart(store)).toBe("sites");
    savePart(store, "catalogs");
    expect(loadPart(store)).toBe("catalogs");
  });

  it("ignores a value it does not know", () => {
    const store = memoryStorage();
    savePart(store, "shops" as never);
    expect(loadPart(store)).toBe("catalogs");
  });
});
