import { describe, expect, it } from "vitest";
import { accountName } from "./google";

describe("accountName", () => {
  it("prefers the email, falls back to the display name", () => {
    expect(
      accountName({ user: { emailAddress: "a@b.c", displayName: "Ana" } }),
    ).toBe("a@b.c");
    expect(accountName({ user: { displayName: "Ana" } })).toBe("Ana");
  });

  it("is null when Drive tells nothing about the user", () => {
    expect(accountName({})).toBeNull();
    expect(accountName(null)).toBeNull();
  });
});
