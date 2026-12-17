import { describe, expect, it } from "vitest";
import {
  organizationChanges,
  organizationKnown,
  organizationSnapshot,
  type OrganizationState,
} from "./organization";
import { changes, merge, stamp } from "./registers";

const state: OrganizationState = {
  hashes: ["aa", "bb"],
  groups: [{ name: "Fiction/Fantasy", position: 2 }],
  members: [{ group: "Fiction/Fantasy", hash: "aa" }],
  tags: [{ hash: "bb", tag: "to|read" }],
};

describe("library registers", () => {
  it("round-trips through a snapshot into Rust's changes", () => {
    const snap = organizationSnapshot(state);
    expect(organizationChanges({ set: snap, remove: [] })).toEqual({
      groups: [{ name: "Fiction/Fantasy", position: 2 }],
      removeGroups: [],
      addMembers: [{ group: "fiction/fantasy", hash: "aa" }],
      removeMembers: [],
      addTags: [{ hash: "bb", tag: "to|read" }],
      removeTags: [],
    });
  });

  it("knows a book's keys only while the book is here", () => {
    const known = organizationKnown(state);
    expect(known("tag.bb|x")).toBe(true);
    expect(known("tag.cc|x")).toBe(false);
    expect(known("member.g|cc")).toBe(false);
    expect(known("group.anything")).toBe(true);
  });

  it("a book removed from a group on the phone leaves it on the PC", () => {
    const pcSnap = organizationSnapshot(state);
    const pc = stamp(null, null, pcSnap, 0, organizationKnown(state));
    const phoneState = { ...state, members: [] };
    const phone = stamp(
      pc,
      pcSnap,
      organizationSnapshot(phoneState),
      100,
      organizationKnown(phoneState),
    );
    const merged = merge(pc, [phone]);
    const c = organizationChanges(
      changes(merged, pcSnap, organizationKnown(state)),
    );
    expect(c?.removeMembers).toEqual([
      { group: "fiction/fantasy", hash: "aa" },
    ]);
  });

  it("says nothing when nothing changed", () => {
    expect(
      organizationChanges({ set: { look: "dark" }, remove: [] }),
    ).toBeNull();
  });
});
