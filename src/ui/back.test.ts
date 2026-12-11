import { describe, expect, it } from "vitest";
import { createBackStack } from "./back";

describe("back stack", () => {
  it("closes the newest layer first", () => {
    const closed: string[] = [];
    const stack = createBackStack(() => {});
    stack.push(() => closed.push("reader"));
    const removeSheet = stack.push(() => closed.push("sheet"));
    stack.press();
    expect(closed).toEqual(["sheet"]);
    removeSheet();
    stack.press();
    expect(closed).toEqual(["sheet", "reader"]);
  });

  it("takes over the back button only while a layer is open", () => {
    const states: boolean[] = [];
    const stack = createBackStack((active) => states.push(active));
    const a = stack.push(() => {});
    const b = stack.push(() => {});
    a();
    b();
    expect(states).toEqual([true, false]);
  });

  it("removing a layer twice is harmless", () => {
    const states: boolean[] = [];
    const stack = createBackStack((active) => states.push(active));
    const a = stack.push(() => {});
    a();
    a();
    expect(states).toEqual([true, false]);
    expect(stack.press()).toBe(false);
  });
});
