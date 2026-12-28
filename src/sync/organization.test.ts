import { describe, expect, it } from "vitest";
import {
  keyParts,
  organizationChanges,
  organizationKnown,
  organizationSnapshot,
  type OrganizationState,
} from "./organization";
import { changes, merge, stamp } from "./registers";

const state: OrganizationState = {
  library: "lib",
  hashes: ["aa", "bb"],
  groups: [{ name: "Fiction/Fantasy", position: 2 }],
  members: [{ group: "Fiction/Fantasy", hash: "aa" }],
  tags: [{ hash: "bb", tag: "to|read" }],
  titles: [{ hash: "aa", title: "Mine" }],
  readMarks: [{ hash: "bb", mark: "toRead" }],
  favourites: ["bb"],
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
      setTitles: [{ hash: "aa", title: "Mine" }],
      removeTitles: [],
      setReadMarks: [{ hash: "bb", mark: "toRead" }],
      removeReadMarks: [],
      addFavourites: ["bb"],
      removeFavourites: [],
    });
  });

  it("knows a book's keys only while the book is here", () => {
    const known = organizationKnown(state);
    expect(known("tag.bb|x")).toBe(true);
    expect(known("tag.cc|x")).toBe(false);
    expect(known("member.g|cc")).toBe(false);
    expect(known("group.anything")).toBe(true);
    expect(known("title.aa")).toBe(true);
    expect(known("title.cc")).toBe(false);
    expect(known("readMark.aa")).toBe(true);
    expect(known("readMark.cc")).toBe(false);
    expect(known("favourite.aa")).toBe(true);
    expect(known("favourite.cc")).toBe(false);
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

  it("the newest rename wins, and a reset travels", () => {
    const pcSnap = organizationSnapshot(state);
    const known = organizationKnown(state);
    const pc = stamp(null, null, pcSnap, 0, known);
    // The phone renames at 100, then the PC resets at 200.
    const phoneState = { ...state, titles: [{ hash: "aa", title: "Phone" }] };
    const phone = stamp(
      pc,
      pcSnap,
      organizationSnapshot(phoneState),
      100,
      organizationKnown(phoneState),
    );
    expect(
      organizationChanges(changes(merge(pc, [phone]), pcSnap, known))
        ?.setTitles,
    ).toEqual([{ hash: "aa", title: "Phone" }]);

    const resetState = { ...state, titles: [] };
    const pcReset = stamp(
      pc,
      pcSnap,
      organizationSnapshot(resetState),
      200,
      organizationKnown(resetState),
    );
    const phoneSnap = organizationSnapshot(phoneState);
    const c = organizationChanges(
      changes(
        merge(phone, [pcReset]),
        phoneSnap,
        organizationKnown(phoneState),
      ),
    );
    expect(c?.removeTitles).toEqual(["aa"]);
  });

  it("sets and clears a reading mark", () => {
    const c = organizationChanges({
      set: { "readMark.aa": "finished" },
      remove: ["readMark.bb"],
    });
    expect(c?.setReadMarks).toEqual([{ hash: "aa", mark: "finished" }]);
    expect(c?.removeReadMarks).toEqual(["bb"]);
    expect(keyParts("readMark.aa")).toEqual({ book: "aa" });
  });

  it("leaves out a mark from a newer Readmax", () => {
    expect(
      organizationChanges({ set: { "readMark.aa": "paused" }, remove: [] }),
    ).toBeNull();
  });

  it("adds a favourite and takes one out", () => {
    const c = organizationChanges({
      set: { "favourite.aa": true },
      remove: ["favourite.bb"],
    });
    expect(c?.addFavourites).toEqual(["aa"]);
    expect(c?.removeFavourites).toEqual(["bb"]);
    expect(keyParts("favourite.aa")).toEqual({ book: "aa" });
  });

  it("leaves out a favourite that holds anything but true", () => {
    expect(
      organizationChanges({ set: { "favourite.aa": "gold" }, remove: [] }),
    ).toBeNull();
  });

  it("says nothing when nothing changed", () => {
    expect(
      organizationChanges({ set: { look: "dark" }, remove: [] }),
    ).toBeNull();
  });
});
