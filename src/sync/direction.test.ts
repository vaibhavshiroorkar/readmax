import { describe, expect, it } from "vitest";
import { receives, sends } from "./direction";

describe("direction", () => {
  it("says who sends and who receives", () => {
    expect([sends("both"), receives("both")]).toEqual([true, true]);
    expect([sends("send"), receives("send")]).toEqual([true, false]);
    expect([sends("receive"), receives("receive")]).toEqual([false, true]);
    expect([sends(), receives()]).toEqual([true, true]);
  });
});
