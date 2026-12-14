import { describe, expect, it } from "vitest";
import {
  dropMessage,
  bookDrop,
  dropPlan,
  HOLD_MS,
  inMiddle,
  press,
  SELECT_MS,
  SLOP_PX,
  step,
  untitledGroup,
  type Gesture,
  type GestureEvent,
} from "./drag";
import { findGroup, groupTree } from "./groupTree";
import { shelf } from "./testing";

const tree = groupTree([
  shelf(1, "Fiction"),
  shelf(2, "Fiction/Untitled group"),
  shelf(3, "untitled GROUP"),
  shelf(4, "Untitled group 2"),
  shelf(5, "Poems/Epic"),
]);
const fiction = findGroup(tree, "Fiction");
const epic = findGroup(tree, "Poems/Epic");

/** Runs events from a press at (0, 0) at time 0; gives the last effect. */
function run(touch: boolean, events: GestureEvent[]) {
  let g: Gesture = press(0, 0, 0, touch);
  const effects = events.map((e) => {
    const next = step(g, e);
    g = next.g;
    return next.effect;
  });
  return { phase: g.phase, effects };
}

const far = SLOP_PX + 1;

describe("untitled group names", () => {
  it("numbers past names taken at the same level, ignoring case", () => {
    expect(untitledGroup(tree, null)).toBe("Untitled group 3");
    expect(untitledGroup(tree, "Fiction")).toBe("Fiction/Untitled group 2");
    expect(untitledGroup(tree, "Poems/Epic")).toBe("Poems/Epic/Untitled group");
    expect(untitledGroup([], null)).toBe("Untitled group");
  });
});

describe("press, hold and drag", () => {
  it("lifts a book held still, then drags it when it moves", () => {
    expect(
      run(false, [
        { type: "move", x: 3, y: 3 },
        { type: "tick", t: HOLD_MS },
        { type: "move", x: far, y: 0 },
        { type: "move", x: 50, y: 50 },
        { type: "up" },
      ]),
    ).toEqual({
      phase: "done",
      effects: ["none", "lift", "drag", "none", "drop"],
    });
  });

  it("leaves a move before the hold to scrolling or clicking", () => {
    expect(
      run(true, [
        { type: "move", x: 0, y: far },
        { type: "tick", t: HOLD_MS },
      ]),
    ).toEqual({ phase: "done", effects: ["end", "none"] });
  });

  it("waits the whole hold before lifting", () => {
    expect(run(false, [{ type: "tick", t: HOLD_MS - 1 }]).effects).toEqual([
      "none",
    ]);
  });

  it("is a plain click when let go before the hold", () => {
    expect(run(true, [{ type: "up" }]).effects).toEqual(["end"]);
  });

  it("selects on the phone when a lifted book stays still", () => {
    expect(
      run(true, [
        { type: "tick", t: HOLD_MS },
        { type: "tick", t: HOLD_MS + SELECT_MS - 1 },
        { type: "tick", t: HOLD_MS + SELECT_MS },
      ]).effects,
    ).toEqual(["lift", "none", "select"]);
  });

  it("selects on the phone when a lifted book is let go", () => {
    expect(
      run(true, [{ type: "tick", t: HOLD_MS }, { type: "up" }]).effects,
    ).toEqual(["lift", "select"]);
  });

  it("leaves a lifted book let go on the PC to the click", () => {
    expect(
      run(false, [
        { type: "tick", t: HOLD_MS },
        { type: "tick", t: HOLD_MS + SELECT_MS },
        { type: "up" },
      ]).effects,
    ).toEqual(["lift", "none", "end"]);
  });

  it("drops nothing when the touch is cancelled", () => {
    expect(
      run(true, [
        { type: "tick", t: HOLD_MS },
        { type: "move", x: far, y: far },
        { type: "cancel" },
        { type: "up" },
      ]).effects,
    ).toEqual(["lift", "drag", "end", "none"]);
  });
});

describe("the drop area of a book", () => {
  const rect = { left: 100, top: 200, width: 100, height: 150 };

  it("is the cover less a fifth on each side", () => {
    expect(inMiddle(rect, 150, 275)).toBe(true);
    expect(inMiddle(rect, 120, 230)).toBe(true);
    expect(inMiddle(rect, 119, 275)).toBe(false);
    expect(inMiddle(rect, 181, 275)).toBe(false);
    expect(inMiddle(rect, 150, 229)).toBe(false);
    expect(inMiddle(rect, 150, 321)).toBe(false);
  });
});

describe("where on a book a drop lands", () => {
  const rect = { left: 100, top: 200, width: 100, height: 150 };

  it("groups on the middle when the order is not manual", () => {
    expect(bookDrop(rect, 150, 275, false)).toBe("group");
    expect(bookDrop(rect, 105, 275, false)).toBeNull();
  });

  // 0.4.24 made Manual the default order and every drop on a book a move,
  // so a book dropped on a book no longer made a group.
  it("groups on the middle and moves on the edges with manual order", () => {
    expect(bookDrop(rect, 150, 275, true)).toBe("group");
    expect(bookDrop(rect, 105, 275, true)).toBe("before");
    expect(bookDrop(rect, 195, 275, true)).toBe("after");
    expect(bookDrop(rect, 140, 205, true)).toBe("before");
    expect(bookDrop(rect, 160, 345, true)).toBe("after");
  });
});

describe("what a drop does", () => {
  it("makes a new group of two books at the top level", () => {
    expect(dropPlan("a", null, { kind: "book", hash: "b" }, tree)).toEqual({
      hashes: ["a", "b"],
      to: "Untitled group 3",
      fresh: true,
      from: null,
    });
  });

  it("makes the new group inside the opened group, and moves both", () => {
    expect(dropPlan("a", fiction, { kind: "book", hash: "b" }, tree)).toEqual({
      hashes: ["a", "b"],
      to: "Fiction/Untitled group 2",
      fresh: true,
      from: fiction,
    });
  });

  it("adds to a group tile, or moves there from the opened group", () => {
    expect(dropPlan("a", null, { kind: "group", path: "Poems" }, tree)).toEqual(
      { hashes: ["a"], to: "Poems", fresh: false, from: null },
    );
    expect(
      dropPlan("a", fiction, { kind: "group", path: "Fiction/X" }, tree),
    ).toEqual({ hashes: ["a"], to: "Fiction/X", fresh: false, from: fiction });
  });

  it("moves up a level, or out of a top-level group", () => {
    expect(dropPlan("a", epic, { kind: "up" }, tree)).toEqual({
      hashes: ["a"],
      to: "Poems",
      fresh: false,
      from: epic,
    });
    expect(dropPlan("a", fiction, { kind: "up" }, tree)).toEqual({
      hashes: ["a"],
      to: null,
      fresh: false,
      from: fiction,
    });
  });

  it("does nothing on the book itself, or up from the top", () => {
    expect(dropPlan("a", null, { kind: "book", hash: "a" }, tree)).toBeNull();
    expect(dropPlan("a", null, { kind: "up" }, tree)).toBeNull();
  });

  it("says what it did, by the last level of each group", () => {
    const title = (h: string) => h.toUpperCase();
    const say = (from: typeof fiction, t: Parameters<typeof dropPlan>[2]) =>
      dropMessage(dropPlan("a", from, t, tree)!, title);
    expect(say(null, { kind: "book", hash: "b" })).toBe(
      "Made Untitled group 3 with A and B.",
    );
    expect(say(null, { kind: "group", path: "Poems/Epic" })).toBe(
      "Added A to Epic.",
    );
    expect(say(epic, { kind: "up" })).toBe("Moved A to Poems.");
    expect(say(fiction, { kind: "up" })).toBe("Took A out of Fiction.");
  });
});
