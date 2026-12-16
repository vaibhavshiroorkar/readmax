import { describe, expect, it } from "vitest";
import { groupMotion } from "./groupMotion";

// The user (2026-12-16): "add animation". Opening a group slides its
// contents in from the side it leads to; going back slides from the other.
describe("the group move animation", () => {
  it("slides in from the right when opening a group", () => {
    expect(groupMotion(null, "Fiction")).toBe("group-in-deeper");
    expect(groupMotion("Fiction", "Fiction/Fantasy")).toBe("group-in-deeper");
  });

  it("slides in from the left when going up", () => {
    expect(groupMotion("Fiction/Fantasy", "Fiction")).toBe("group-in-up");
    expect(groupMotion("Fiction", null)).toBe("group-in-up");
  });

  it("does not move between groups at the same level", () => {
    expect(groupMotion("Fiction", "Poems")).toBe("group-in-same");
  });

  it("does not move when nothing changed", () => {
    expect(groupMotion("Fiction", "Fiction")).toBe("");
  });
});
