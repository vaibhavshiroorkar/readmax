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

import type { Directions } from "../sync/accountDirection";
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
const onDirection = vi.fn();
const button = (name: string) =>
  [...host.querySelectorAll("button")].find(
    (b) => (b.getAttribute("aria-label") ?? b.textContent) === name,
  );
const click = (name: string) => act(async () => button(name)!.click());

async function show(directions: Directions | null) {
  const devices: Devices = {
    rows: [row("pc", true), row("phone"), row("tablet")],
    error: null,
    rename: async () => {},
    remove,
  };
  await act(async () =>
    root.render(
      createElement(DevicesSection, {
        devices,
        directions,
        saving: false,
        onDirection,
      }),
    ),
  );
}
const choices = (label: string) => [
  ...host.querySelectorAll<HTMLButtonElement>(
    `[aria-label="Sync direction of ${label}"] button`,
  ),
];
const chosen = (label: string) =>
  choices(label).find((b) => b.getAttribute("aria-pressed") === "true")
    ?.textContent;

beforeEach(async () => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  remove.mockClear();
  host = document.createElement("div");
  root = createRoot(host);
  onDirection.mockClear();
  await show({ phone: "receive", tablet: "send" });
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
    expect(remove).toHaveBeenCalledWith("phone");
  });

  it("offers no removal of this device only", () => {
    expect(button("Remove pc")).toBeUndefined();
    expect(button("Remove tablet")).toBeDefined();
  });
});

describe("the direction of each device", () => {
  it("shows every device's, and what one way means for deletes", () => {
    expect(chosen("pc")).toBe("Both ways");
    expect(chosen("phone")).toBe("Get only");
    expect(chosen("tablet")).toBe("Send only");
    expect(host.textContent).toContain(
      "Books added or deleted on this device stay on it.",
    );
    expect(host.textContent).toContain(
      "Gets nothing from the others, deletes included.",
    );
  });

  it("sets any device's, this one's too", async () => {
    for (const [device, label, value] of [
      ["phone", "Both ways", "both"],
      ["pc", "Send only", "send"],
    ]) {
      await act(async () =>
        choices(device)
          .find((b) => b.textContent === label)!
          .click(),
      );
      expect(onDirection).toHaveBeenLastCalledWith(device, value);
    }
  });

  it("offers none before the first sync has read the rule", async () => {
    await show(null);
    expect(choices("pc")).toEqual([]);
  });

  it("shows on the closed row, so no device has to be opened to see it", () => {
    const rows = [...host.querySelectorAll("summary")].map(
      (s) => s.querySelector("small")!.textContent,
    );
    expect(rows[0]).toBe("This device, both ways");
    expect(rows[1]).toMatch(/^Seen .*, get only$/);
  });

  it("says so when no device sends", async () => {
    expect(host.textContent).not.toContain("No device sends");
    await show({ pc: "receive", phone: "receive", tablet: "receive" });
    expect(host.textContent).toContain("No device sends");
  });
});
