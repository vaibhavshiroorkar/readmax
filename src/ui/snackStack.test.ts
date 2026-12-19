import { describe, expect, it } from "vitest";
import {
  dropSnack,
  expireSnacks,
  nextExpiry,
  pushSnack,
  SHOWN_MS,
  topSnack,
  WITH_ACTION_MS,
  type Snack,
} from "./snackStack";

const keys = (stack: readonly Snack[]) => stack.map((s) => s.key);

describe("pushSnack", () => {
  it("shows the newest message on top", () => {
    let stack = pushSnack([], { key: "a", text: "A" }, 0);
    stack = pushSnack(stack, { key: "b", text: "B" }, 0);
    expect(topSnack(stack)?.text).toBe("B");
    expect(topSnack([])).toBeNull();
  });

  it("replaces a message with the same key where it stands", () => {
    let stack = pushSnack([], { key: "update", text: "10%" }, 0);
    stack = pushSnack(stack, { key: "n", text: "Added" }, 0);
    stack = pushSnack(stack, { key: "update", text: "20%" }, 0);
    expect(keys(stack)).toEqual(["update", "n"]);
    expect(stack[0].text).toBe("20%");
  });

  it("lets plain notes go by themselves and keeps errors", () => {
    const stack = pushSnack(
      pushSnack([], { key: "e", text: "Failed", tone: "error" }, 100),
      { key: "n", text: "Added" },
      100,
    );
    expect(stack[0].until).toBeNull();
    expect(stack[1].until).toBe(100 + SHOWN_MS);
  });

  it("gives a note with a button longer, and a sticky one no end", () => {
    const run = () => undefined;
    const acted = pushSnack(
      [],
      { key: "u", text: "x", action: { label: "Undo", run } },
      0,
    );
    expect(acted[0].until).toBe(WITH_ACTION_MS);
    const sticky = pushSnack([], { key: "s", text: "x", sticky: true }, 0);
    expect(sticky[0].until).toBeNull();
  });

  it("drops the oldest passing note when too many wait", () => {
    let stack = pushSnack([], { key: "e", text: "E", tone: "error" }, 0);
    for (const k of ["a", "b", "c", "d"])
      stack = pushSnack(stack, { key: k, text: k }, 0);
    expect(keys(stack)).toEqual(["e", "b", "c", "d"]);
  });
});

describe("expiry", () => {
  it("removes notes whose time is up and says when the next one ends", () => {
    let stack: readonly Snack[] = pushSnack(
      [],
      { key: "e", text: "E", tone: "error" },
      0,
    );
    stack = pushSnack(stack, { key: "a", text: "A" }, 0);
    stack = pushSnack(stack, { key: "b", text: "B" }, 1000);
    expect(nextExpiry(stack)).toBe(SHOWN_MS);
    stack = expireSnacks(stack, SHOWN_MS);
    expect(keys(stack)).toEqual(["e", "b"]);
    expect(nextExpiry(stack)).toBe(1000 + SHOWN_MS);
    expect(nextExpiry(expireSnacks(stack, 1000 + SHOWN_MS))).toBeNull();
  });

  it("keeps the same stack when nothing changes", () => {
    const stack = pushSnack([], { key: "a", text: "A" }, 0);
    expect(expireSnacks(stack, 1)).toBe(stack);
    expect(dropSnack(stack, "missing")).toBe(stack);
    expect(dropSnack(stack, "a")).toEqual([]);
  });
});
