// @vitest-environment jsdom
// Whole drags on the page of a tier list, from the press to what is stored.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  placeTierBook: vi.fn(async () => {}),
  changeTierRow: vi.fn(async () => {}),
}));
vi.mock("./api", () => api);

import { HOLD_MS, SELECT_MS } from "../library/drag";
import { book } from "../library/testing";
import type { TierBook } from "./tiers";
import { TiersView } from "./TiersView";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const at = (hash: string, row: number | null): TierBook => ({
  list: "l1",
  hash,
  row,
  spot: 0,
  title: hash,
  author: null,
});
const list = {
  id: "l1",
  name: "Fantasy",
  rows: [
    { id: 1, name: "S", colour: 1 },
    { id: 2, name: "A", colour: 2 },
    { id: 3, name: "B", colour: 3 },
  ],
};
// S: aa bb cc. A: dd. B is empty. Not ranked: ee.
const books = [
  at("aa", 1),
  at("bb", 1),
  at("cc", 1),
  at("dd", 2),
  at("ee", null),
];

/** jsdom has no layout. Each row is a band of 100, in page order; its books
 *  are 50 wide from x = 100, 60 apart. */
const BAND = 100;
const bandOf = (el: Element) =>
  [...document.querySelectorAll("section")].indexOf(el.closest("section")!);
function rect(this: Element): DOMRect {
  const top = bandOf(this) * BAND;
  const li = this.closest("li");
  if (!li) return new DOMRect(0, top, 800, BAND);
  const n = [...li.parentElement!.children].indexOf(li);
  return new DOMRect(100 + n * 60, top + 10, 50, 80);
}
const onto = (band: number, x: number): [number, number] => [
  x,
  band * BAND + 50,
];

let unmount = () => {};
beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  Element.prototype.getBoundingClientRect = rect;
  Element.prototype.scrollIntoView = () => {};
  window.scrollBy = () => {};
  Element.prototype.animate = () =>
    ({ finished: Promise.resolve() }) as unknown as Animation;
  document.elementFromPoint = (_x, y) =>
    document.querySelectorAll("section")[Math.floor(y / BAND)] ?? null;
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  unmount = () => act(() => root.unmount());
  act(() =>
    root.render(
      <TiersView
        tiers={{ lists: [list], books }}
        list={list}
        books={["aa", "bb", "cc", "dd", "ee"].map((hash) =>
          book({ hash, title: hash }),
        )}
        dir={{ cached: "", custom: "" }}
        change={async (run) => run()}
        say={vi.fn()}
        onOpen={vi.fn()}
        onDetails={vi.fn()}
        onList={vi.fn()}
      />,
    ),
  );
});
afterEach(() => {
  act(() => vi.runOnlyPendingTimers());
  vi.useRealTimers();
  unmount();
  document.body.innerHTML = "";
});

let pointerType = "mouse";
function pointer(
  type: string,
  [clientX, clientY]: [number, number],
  on?: Element,
) {
  const e = new MouseEvent(type, {
    bubbles: true,
    clientX,
    clientY,
    button: 0,
  });
  Object.assign(e, { pointerType, isPrimary: true });
  Object.defineProperty(e, "pointerType", { value: pointerType });
  act(() => void (on ?? window).dispatchEvent(e));
}
const cover = (title: string) =>
  [...document.querySelectorAll("button")].find((b) => b.title === title)!;
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const centre = (el: Element): [number, number] => {
  const r = el.getBoundingClientRect();
  return [r.left + r.width / 2, r.top + r.height / 2];
};
function start(title: string, by: "mouse" | "touch" = "mouse") {
  pointerType = by;
  const el = cover(title);
  pointer("pointerdown", centre(el), el);
  if (by === "touch") wait(HOLD_MS);
}
const marks = () =>
  [...document.querySelectorAll("[data-drop-over]")].map((el) => [
    el.getAttribute("data-tier-book") ?? el.getAttribute("aria-label"),
    el.getAttribute("data-drop-over"),
  ]);
const sheet = () => document.querySelector('[role="dialog"]');

describe("dragging a book in a tier list", () => {
  it("moves it to a place inside another row", () => {
    start("dd");
    pointer("pointermove", onto(0, 165));
    expect(marks()).toEqual([["bb", "before"]]);
    expect(document.querySelectorAll(".drag-ghost")).toHaveLength(1);
    pointer("pointerup", onto(0, 165));
    expect(api.placeTierBook).toHaveBeenCalledExactlyOnceWith(
      "l1",
      "dd",
      1,
      "bb",
    );
    expect(marks()).toEqual([]);
  });

  it("moves it to the end of a row, an empty row and Not ranked", () => {
    for (const [title, to, row] of [
      ["dd", onto(0, 700), 1],
      ["aa", onto(2, 300), 3],
      ["aa", onto(3, 700), null],
      ["ee", onto(1, 700), 2],
    ] as const) {
      api.placeTierBook.mockClear();
      start(title);
      pointer("pointermove", [...to]);
      pointer("pointerup", [...to]);
      wait(500);
      expect(api.placeTierBook).toHaveBeenCalledExactlyOnceWith(
        "l1",
        title,
        row,
        null,
      );
    }
  });

  it("moves it within its row", () => {
    start("cc");
    pointer("pointermove", onto(0, 105));
    pointer("pointerup", onto(0, 105));
    expect(api.placeTierBook).toHaveBeenCalledExactlyOnceWith(
      "l1",
      "cc",
      1,
      "aa",
    );
  });

  it("writes nothing when dropped where it stood or outside the rows", () => {
    for (const to of [onto(0, 155), onto(0, 245 - 60), onto(9, 300)]) {
      start("bb");
      pointer("pointermove", onto(1, 300));
      pointer("pointermove", to);
      expect(marks()).toEqual([]);
      pointer("pointerup", to);
      wait(500);
    }
    expect(api.placeTierBook).not.toHaveBeenCalled();
    expect(sheet()).toBeNull();
  });

  it("leaves the list as it was on Escape, and opens nothing on letting go", () => {
    start("dd");
    pointer("pointermove", onto(0, 165));
    act(
      () =>
        void window.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Escape", cancelable: true }),
        ),
    );
    expect(marks()).toEqual([]);
    expect(document.documentElement.className).not.toContain("book-dragging");
    wait(2000);
    pointer("pointermove", onto(0, 300));
    pointer("pointerup", onto(0, 300));
    act(() => cover("dd").click());
    expect(api.placeTierBook).not.toHaveBeenCalled();
    expect(sheet()).toBeNull();
    // The next click is an ordinary one.
    wait(500);
    act(() => cover("dd").click());
    expect(sheet()).not.toBeNull();
  });

  it("leaves the list as it was when the touch is cancelled", () => {
    start("dd", "touch");
    pointer("pointermove", onto(0, 165));
    expect(marks()).toEqual([["bb", "before"]]);
    pointer("pointercancel", onto(0, 165));
    expect(marks()).toEqual([]);
    expect(api.placeTierBook).not.toHaveBeenCalled();
  });

  it("needs a finger to hold first, so a swipe scrolls", () => {
    pointerType = "touch";
    pointer("pointerdown", centre(cover("dd")), cover("dd"));
    pointer("pointermove", onto(0, 165));
    wait(HOLD_MS + SELECT_MS);
    pointer("pointerup", onto(0, 165));
    expect(api.placeTierBook).not.toHaveBeenCalled();
    start("dd", "touch");
    pointer("pointermove", onto(0, 165));
    pointer("pointerup", onto(0, 165));
    expect(api.placeTierBook).toHaveBeenCalledExactlyOnceWith(
      "l1",
      "dd",
      1,
      "bb",
    );
  });

  it("opens the book's sheet when a finger holds it still", () => {
    start("dd", "touch");
    wait(SELECT_MS);
    expect(sheet()?.getAttribute("aria-label")).toBe("dd");
    // Let go much later: that click must not close the sheet again.
    wait(2000);
    pointer("pointerup", centre(cover("dd")));
    act(() => document.querySelector<HTMLElement>(".sheet-scrim")!.click());
    wait(500);
    expect(sheet()).not.toBeNull();
    expect(api.placeTierBook).not.toHaveBeenCalled();
  });
});

const named = (name: string) =>
  [...document.querySelectorAll("button")].find(
    (b) => (b.getAttribute("aria-label") ?? b.textContent) === name,
  )!;

describe("the sheet of a row", () => {
  it("gives the row a colour, and nothing else", () => {
    act(() => named("S: name and colour").click());
    expect(named("Red").getAttribute("aria-pressed")).toBe("true");
    act(() => named("Blue").click());
    expect(api.changeTierRow).toHaveBeenCalledExactlyOnceWith("l1", 1, {
      colour: 5,
    });
    // It stays open: another colour is one tap away.
    expect(sheet()?.getAttribute("aria-label")).toBe("Row S");
    act(() => named("Red").click());
    expect(api.changeTierRow).toHaveBeenCalledTimes(1);
  });

  it("renames the row, up to 20 characters", () => {
    act(() => named("A: name and colour").click());
    const input = document.querySelector("input")!;
    expect(input.maxLength).toBe(20);
    act(() => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )!.set!.call(input, " Good ");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    act(() => named("Rename").click());
    expect(api.changeTierRow).toHaveBeenCalledExactlyOnceWith("l1", 2, {
      name: "Good",
    });
  });
});
