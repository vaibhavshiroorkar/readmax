// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { FolderSetup } from "./FolderSetup";

vi.mock("../firstLaunch", () => ({
  SUGGESTED_FOLDER: "Documents/Readmax",
  startFirstLaunch: () => Promise.resolve("ask"),
  pickMainFolder: () => Promise.resolve(false),
  markSetupDone: () => undefined,
}));
vi.mock("@tauri-apps/plugin-log", () => ({ error: () => Promise.resolve() }));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  document.body.innerHTML = "";
});

// The system picker refuses the Download folder itself ("Can't use this
// folder") but takes a folder inside it (seen on the emulator, Android 17).
// Readmax cannot list Download without a storage permission, so the
// welcome sheet says it to everyone.
it("tells the user to move books loose in Download into a folder inside it", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  await act(async () => {
    createRoot(host).render(<FolderSetup onAdded={() => Promise.resolve()} />);
    await Promise.resolve();
  });
  const text = document.body.textContent ?? "";
  expect(text).toContain("Where your books live");
  expect(text).toMatch(/Download/);
  expect(text).toMatch(/folder inside it/);
});
