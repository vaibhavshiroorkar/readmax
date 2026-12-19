import { describe, expect, it } from "vitest";
import { readDirection, receives, sends, writeDirection } from "./direction";

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    data,
  };
}

describe("direction", () => {
  it("is both ways until set, and stores nothing for both ways", () => {
    const s = memoryStorage();
    expect(readDirection(s)).toBe("both");
    writeDirection(s, "send");
    expect(readDirection(s)).toBe("send");
    writeDirection(s, "both");
    expect(s.data.size).toBe(0);
  });

  it("reads an unknown value as both ways", () => {
    const s = memoryStorage();
    s.setItem("readmax.sync.direction", "sideways");
    expect(readDirection(s)).toBe("both");
  });

  it("says who sends and who receives", () => {
    expect([sends("both"), receives("both")]).toEqual([true, true]);
    expect([sends("send"), receives("send")]).toEqual([true, false]);
    expect([sends("receive"), receives("receive")]).toEqual([false, true]);
    expect([sends(), receives()]).toEqual([true, true]);
  });
});
