// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Updates } from "../update/useUpdate";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke }));
vi.mock("@tauri-apps/plugin-log", () => ({ error: async () => undefined }));
vi.mock("../update/UpdateCheck", () => ({ UpdateCheck: () => null }));

const { About } = await import("./About");

let root: Root;

beforeEach(() => {
  invoke.mockReset().mockResolvedValue(undefined);
  root = createRoot(document.body.appendChild(document.createElement("div")));
  act(() => root.render(<About updates={{} as Updates} />));
});

afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
});

async function press(label: string) {
  const row = [...document.querySelectorAll("button")].find((b) =>
    b.textContent?.startsWith(label),
  );
  await act(async () => row!.click());
}

it("opens the documentation and the website", async () => {
  await press("Documentation");
  expect(invoke).toHaveBeenLastCalledWith("open_site_page", { page: "help" });
  await press("Readmax website");
  expect(invoke).toHaveBeenLastCalledWith("open_site_page", { page: "home" });
});

it("says so when the browser does not open", async () => {
  invoke.mockRejectedValue("no browser");
  await press("Documentation");
  expect(document.querySelector("[role=alert]")?.textContent).toContain(
    "no browser",
  );
});
