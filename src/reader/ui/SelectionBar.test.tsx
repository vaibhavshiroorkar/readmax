// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const invoke = vi.hoisted(() => vi.fn(async () => undefined));
const place = vi.hoisted(() => ({ sheet: true }));
vi.mock("@tauri-apps/api/core", () => ({ invoke }));
vi.mock("../google/api", () => ({
  hasGoogleSheet: () => place.sheet,
  searchInBrowser: (text: string) =>
    (invoke as (...a: unknown[]) => Promise<void>)("search_web", { text }),
}));
vi.mock("../../util/log", () => ({
  logFailure: (_t: string, e: unknown) => String(e),
}));

const { SelectionBar } = await import("./SelectionBar");

beforeEach(() => invoke.mockClear());
afterEach(() => {
  document.body.innerHTML = "";
});

async function search() {
  const seen = { google: vi.fn(), done: vi.fn() };
  const host = document.createElement("div");
  document.body.append(host);
  await act(async () =>
    createRoot(host).render(
      <SelectionBar
        selection={{ text: "a truth", word: null }}
        onDefine={() => undefined}
        onGoogle={seen.google}
        onDone={seen.done}
        onError={() => undefined}
      />,
    ),
  );
  await act(async () =>
    [...host.querySelectorAll("button")]
      .find((b) => b.textContent === "Search Google")!
      .click(),
  );
  return seen;
}

it("opens Readmax's own Google sheet on Windows", async () => {
  place.sheet = true;
  const seen = await search();
  expect(seen.google).toHaveBeenCalledWith("a truth");
  expect(invoke).not.toHaveBeenCalled();
});

it("leaves the search to native code or the browser elsewhere", async () => {
  place.sheet = false;
  const seen = await search();
  expect(seen.google).not.toHaveBeenCalled();
  expect(invoke).toHaveBeenCalledWith("search_web", { text: "a truth" });
  expect(seen.done).toHaveBeenCalledOnce();
  // Android pauses the page under the sheet: a selection still there would
  // stay on screen, and its handles take the tap that closes the sheet.
  expect(seen.done.mock.invocationCallOrder[0]).toBeLessThan(
    invoke.mock.invocationCallOrder[0],
  );
});
