import { describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({
  addPluginListener: vi.fn(),
  invoke: vi.fn(),
}));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));

import { isReadOnlyFolder } from "./api";

describe("isReadOnlyFolder", () => {
  it("spots Android's read-only folder error, as Tauri wraps it", () => {
    expect(
      isReadOnlyFolder(
        "Readmax can only read this folder. Allow downloads to save books into it.",
      ),
    ).toBe(true);
    expect(
      isReadOnlyFolder(
        "internal: Readmax can only read this folder. Allow downloads to save books into it.",
      ),
    ).toBe(true);
  });

  it("leaves other download errors alone", () => {
    expect(isReadOnlyFolder("the download stopped at 10 of 20 bytes")).toBe(
      false,
    );
  });
});
