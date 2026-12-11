import { describe, expect, it } from "vitest";
import { DragTracker, dragCompletes } from "./gesture";

describe("dragCompletes", () => {
  it("completes past a third of the size", () => {
    expect(dragCompletes(140, 400, 0)).toBe(true);
    expect(dragCompletes(120, 400, 0)).toBe(false);
  });

  it("completes a quick flick, but not a twitch", () => {
    expect(dragCompletes(40, 400, 0.8)).toBe(true);
    expect(dragCompletes(10, 400, 2)).toBe(false);
  });

  it("never completes a drag the wrong way", () => {
    expect(dragCompletes(-200, 400, 3)).toBe(false);
  });
});

describe("DragTracker", () => {
  it("reports distance and the speed of the last move", () => {
    const t = new DragTracker(100, 0);
    expect(t.move(130, 100)).toBe(30);
    expect(t.move(190, 120)).toBe(90);
    expect(t.velocity).toBe(3);
  });
});
