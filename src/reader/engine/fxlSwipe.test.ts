// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { fxlSwipe, swipeTurn } from "./fxlSwipe";

describe("swipeTurn", () => {
  const width = 400;

  it("turns when the finger drags past half the page", () => {
    // Finger moves left: the page on the right comes in, as in foliate.
    expect(swipeTurn(-210, 0, width)).toBe("right");
    expect(swipeTurn(210, 0, width)).toBe("left");
  });

  it("turns on a short fast flick", () => {
    // 60 px, but at 0.5 px/ms: foliate's snap adds velocity times the page.
    expect(swipeTurn(-60, -0.5, width)).toBe("right");
  });

  it("stays on a short slow drag", () => {
    expect(swipeTurn(-60, -0.05, width)).toBeNull();
    expect(swipeTurn(0, 0, width)).toBeNull();
  });

  it("stays when the flick goes back against the drag", () => {
    expect(swipeTurn(-150, 0.4, width)).toBeNull();
  });
});

type Point = { x: number; y: number };

/** jsdom has no Touch constructor; the code reads only these fields. */
function touch(target: EventTarget, type: string, at: Point, fingers = 1) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  const point = { screenX: at.x, screenY: at.y };
  Object.assign(event, {
    changedTouches: [point],
    touches:
      type === "touchend" ? [] : Array.from({ length: fingers }, () => point),
  });
  target.dispatchEvent(event);
  return event;
}

function drag(target: EventTarget, from: Point, to: Point, steps = 4) {
  touch(target, "touchstart", from);
  const moves: Event[] = [];
  for (let i = 1; i <= steps; i++)
    moves.push(
      touch(target, "touchmove", {
        x: from.x + ((to.x - from.x) * i) / steps,
        y: from.y + ((to.y - from.y) * i) / steps,
      }),
    );
  touch(target, "touchend", to);
  return moves;
}

function host(width = 400): HTMLElement {
  const el = document.createElement("div");
  el.getBoundingClientRect = () => new DOMRect(0, 0, width, 600);
  document.body.append(el);
  return el;
}

/** Lets the swipe's promise chain finish. */
const settle = () => new Promise((r) => setTimeout(r, 0));

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe("fxlSwipe", () => {
  it("turns to the right page on a swipe to the left", async () => {
    const el = host();
    const turn = vi.fn(() => Promise.resolve());
    fxlSwipe(el, { animated: () => false, turn });
    drag(el, { x: 350, y: 300 }, { x: 50, y: 310 });
    await settle();
    expect(turn).toHaveBeenCalledExactlyOnceWith("right");
  });

  it("holds the browser's scroll once the drag is sideways", () => {
    const el = host();
    fxlSwipe(el, { animated: () => false, turn: () => Promise.resolve() });
    const moves = drag(el, { x: 350, y: 300 }, { x: 50, y: 300 });
    expect(moves[moves.length - 1].defaultPrevented).toBe(true);
  });

  it("leaves an up or down drag to the page, for a page wider than tall", async () => {
    const el = host();
    const turn = vi.fn(() => Promise.resolve());
    fxlSwipe(el, { animated: () => false, turn });
    const moves = drag(el, { x: 200, y: 500 }, { x: 150, y: 100 });
    await settle();
    expect(turn).not.toHaveBeenCalled();
    expect(moves.some((m) => m.defaultPrevented)).toBe(false);
  });

  it("does not turn on a tap that jitters a few pixels", async () => {
    const el = host();
    const turn = vi.fn(() => Promise.resolve());
    fxlSwipe(el, { animated: () => false, turn });
    drag(el, { x: 200, y: 300 }, { x: 196, y: 301 }, 1);
    await settle();
    expect(turn).not.toHaveBeenCalled();
  });

  it("ignores two fingers, which pinch", async () => {
    const el = host();
    const turn = vi.fn(() => Promise.resolve());
    fxlSwipe(el, { animated: () => false, turn });
    touch(el, "touchstart", { x: 350, y: 300 }, 2);
    touch(el, "touchmove", { x: 50, y: 300 }, 2);
    touch(el, "touchend", { x: 50, y: 300 });
    await settle();
    expect(turn).not.toHaveBeenCalled();
  });

  it("hears swipes inside a page's own document", async () => {
    const el = host();
    const turn = vi.fn(() => Promise.resolve());
    const swipe = fxlSwipe(el, { animated: () => false, turn });
    const doc = document.implementation.createHTMLDocument("page");
    swipe.listen(doc);
    drag(doc, { x: 50, y: 300 }, { x: 350, y: 300 });
    await settle();
    expect(turn).toHaveBeenCalledExactlyOnceWith("left");
  });

  it("leaves a zoomed page free to pan sideways until its edge", async () => {
    const el = host();
    Object.defineProperties(el, {
      scrollWidth: { value: 800 },
      clientWidth: { value: 400 },
    });
    const turn = vi.fn(() => Promise.resolve());
    fxlSwipe(el, { animated: () => false, turn });
    // At the left edge, a finger moving left pans to the right half.
    drag(el, { x: 350, y: 300 }, { x: 50, y: 300 });
    await settle();
    expect(turn).not.toHaveBeenCalled();
    // A finger moving right at the left edge has nothing to pan: it turns.
    drag(el, { x: 50, y: 300 }, { x: 350, y: 300 });
    await settle();
    expect(turn).toHaveBeenCalledExactlyOnceWith("left");
  });

  it("slides the page with the finger and back into place when animated", async () => {
    const el = host();
    const animate = vi.fn(() => ({ finished: Promise.resolve() }));
    (el as unknown as { animate: typeof animate }).animate = animate;
    const turn = vi.fn(() => Promise.resolve());
    fxlSwipe(el, { animated: () => true, turn });
    touch(el, "touchstart", { x: 350, y: 300 });
    touch(el, "touchmove", { x: 300, y: 300 });
    touch(el, "touchmove", { x: 250, y: 300 });
    expect(el.style.transform).toBe("translateX(-100px)");
    touch(el, "touchend", { x: 250, y: 300 });
    await settle();
    expect(turn).toHaveBeenCalledExactlyOnceWith("right");
    // Out to the left, then the new page in from the right.
    expect(animate).toHaveBeenCalledTimes(2);
    expect(el.style.transform).toBe("");
  });

  it("springs back without turning on a short slow drag when animated", async () => {
    const el = host();
    const animate = vi.fn(() => ({ finished: Promise.resolve() }));
    (el as unknown as { animate: typeof animate }).animate = animate;
    const turn = vi.fn(() => Promise.resolve());
    fxlSwipe(el, { animated: () => true, turn });
    let t = 0;
    vi.spyOn(performance, "now").mockImplementation(() => (t += 200));
    drag(el, { x: 300, y: 300 }, { x: 260, y: 300 });
    await settle();
    expect(turn).not.toHaveBeenCalled();
    expect(animate).toHaveBeenCalledTimes(1);
    expect(el.style.transform).toBe("");
  });

  it("puts the page back when the turn fails", async () => {
    const el = host();
    (el as unknown as { animate: unknown }).animate = () => ({
      finished: Promise.resolve(),
    });
    const turn = vi.fn(() => Promise.reject(new Error("no page")));
    const failed = vi.fn();
    fxlSwipe(el, { animated: () => true, turn, onError: failed });
    drag(el, { x: 350, y: 300 }, { x: 50, y: 300 });
    await settle();
    await settle();
    expect(failed).toHaveBeenCalledOnce();
    expect(el.style.transform).toBe("");
  });

  it("keeps a held comic image from starting a drag, which cancels the swipe", () => {
    // Seen on the emulator: hold, then drag, and Android lifted the page
    // image as a drag ghost and sent touchcancel; the page never moved.
    const el = host();
    const swipe = fxlSwipe(el, {
      animated: () => false,
      turn: () => Promise.resolve(),
    });
    const doc = document.implementation.createHTMLDocument("page");
    swipe.listen(doc);
    const img = doc.createElement("img");
    doc.body.append(img);
    const drag = new Event("dragstart", { bubbles: true, cancelable: true });
    img.dispatchEvent(drag);
    expect(drag.defaultPrevented).toBe(true);
  });

  it("stops listening when destroyed", async () => {
    const el = host();
    const turn = vi.fn(() => Promise.resolve());
    fxlSwipe(el, { animated: () => false, turn }).destroy();
    drag(el, { x: 350, y: 300 }, { x: 50, y: 300 });
    await settle();
    expect(turn).not.toHaveBeenCalled();
  });
});
