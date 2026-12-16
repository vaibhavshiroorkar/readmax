import { describe, expect, it } from "vitest";
import { firstLaunchStep } from "./firstLaunch";

describe("firstLaunchStep", () => {
  it("makes the folder on a PC with an empty library", () => {
    expect(firstLaunchStep(0, false)).toBe("make");
  });

  it("asks on Android with an empty library", () => {
    expect(firstLaunchStep(0, true)).toBe("ask");
  });

  it("leaves a library that has a folder alone", () => {
    expect(firstLaunchStep(1, false)).toBe("none");
    expect(firstLaunchStep(3, true)).toBe("none");
  });
});
