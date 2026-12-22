// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { FoldersView, scannedText } from "./FoldersView";

vi.mock("@tauri-apps/api/core", () => ({
  invoke: (cmd: string) =>
    Promise.resolve(
      cmd === "get_rules"
        ? { exclude: [], minPdfKb: 0, minPdfPages: 0 }
        : { id: 1, path: "C:\\Books", books: 2, lastScanAt: null },
    ),
}));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

describe("scannedText", () => {
  it("says how long ago a folder was scanned, not a full timestamp", () => {
    const now = 1_800_000_000_000;
    expect(scannedText(now - 10 * 60_000, now)).toBe("scanned 10 minutes ago");
    expect(scannedText(null, now)).toBe("not scanned yet");
  });
});

describe("FoldersView", () => {
  // The user (2026-12-22): the main folder is chosen in My files "instead of
  // settings".
  it("lists the folders without a main folder setting", async () => {
    const host = document.createElement("div");
    await act(async () =>
      createRoot(host).render(
        <FoldersView
          folders={[
            {
              id: 1,
              path: "C:\\Books",
              addedAt: 1,
              lastScanAt: null,
              books: 2,
            },
          ]}
          lastReport={null}
          onChanged={() => Promise.resolve()}
        />,
      ),
    );
    expect(host.textContent).toContain("Watched folders");
    expect(host.textContent).not.toContain("Main folder");
    expect(host.querySelector("select")).toBeNull();
  });
});
