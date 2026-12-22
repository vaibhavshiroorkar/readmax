// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../account/google", () => ({ accessToken: async () => null }));
vi.mock("../sync/sync", () => ({
  deviceId: () => "pc",
  errorText: String,
  kindOf: () => null,
}));

import { DevicesSection, type Devices } from "./DevicesSection";

const row = (id: string, self = false) => ({
  id,
  label: id,
  self,
  lastSeen: 0,
  old: false,
});
let root: Root;
let host: HTMLElement;
const remove = vi.fn(async () => {});
const button = (name: string) =>
  [...host.querySelectorAll("button")].find(
    (b) => (b.getAttribute("aria-label") ?? b.textContent) === name,
  );
const click = (name: string) => act(async () => button(name)!.click());

beforeEach(async () => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  remove.mockClear();
  host = document.createElement("div");
  root = createRoot(host);
  const devices: Devices = {
    rows: [row("pc", true), row("phone"), row("main")],
    error: null,
    labelOf: (id) => id,
    rename: async () => {},
    remove,
  };
  await act(async () =>
    root.render(createElement(DevicesSection, { devices, main: "main" })),
  );
});
afterEach(() => act(() => root.unmount()));

describe("removing a device from its row", () => {
  it("asks first, and removes only after a yes", async () => {
    await click("Remove phone");
    expect(remove).not.toHaveBeenCalled();
    await click("Cancel");
    expect(button("Remove")).toBeUndefined();
    await click("Remove phone");
    await click("Remove");
    expect(remove).toHaveBeenCalledWith("phone", "main");
  });

  it("offers no X for this device or the main one", () => {
    expect(button("Remove pc")).toBeUndefined();
    expect(button("Remove main")).toBeUndefined();
  });
});
