// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { UpdateBanner } from "./UpdateBanner";
import { UpdateCheck } from "./UpdateCheck";
import { hiddenFor, type UpdateState } from "./useUpdate";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  document.body.innerHTML = "";
});

function render(node: React.ReactNode) {
  const host = document.createElement("div");
  document.body.append(host);
  act(() => createRoot(host).render(node));
  return host;
}

const available: UpdateState = {
  kind: "available",
  version: "9.9.9",
  install: () => Promise.resolve(),
};

describe("UpdateBanner", () => {
  it("can be dismissed", () => {
    const onDismiss = vi.fn();
    const host = render(
      <UpdateBanner
        state={available}
        onInstall={vi.fn()}
        onDismiss={onDismiss}
      />,
    );
    const close = host.querySelector<HTMLButtonElement>(
      'button[aria-label="Dismiss"]',
    );
    expect(close).not.toBeNull();
    act(() => close!.click());
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it("stays out of the library while checking or up to date", () => {
    for (const state of [
      { kind: "checking" },
      { kind: "current" },
      { kind: "off" },
    ] as UpdateState[]) {
      const host = render(
        <UpdateBanner state={state} onInstall={vi.fn()} onDismiss={vi.fn()} />,
      );
      expect(host.textContent).toBe("");
    }
  });
});

describe("hiddenFor", () => {
  it("keeps a dismissed version out of the banner, not a newer one", () => {
    expect(hiddenFor(available, "9.9.9")).toBe(true);
    expect(hiddenFor(available, "9.9.8")).toBe(false);
    expect(hiddenFor(available, null)).toBe(false);
  });
});

describe("UpdateCheck", () => {
  it("checks on request and says when the app is current", () => {
    const onCheck = vi.fn();
    const host = render(
      <UpdateCheck
        state={{ kind: "idle" }}
        onCheck={onCheck}
        onInstall={vi.fn()}
      />,
    );
    const button = [...host.querySelectorAll("button")].find(
      (b) => b.textContent === "Check for updates",
    );
    act(() => button!.click());
    expect(onCheck).toHaveBeenCalledOnce();

    const current = render(
      <UpdateCheck
        state={{ kind: "current" }}
        onCheck={vi.fn()}
        onInstall={vi.fn()}
      />,
    );
    expect(current.textContent).toContain("You have the newest version.");
  });

  it("offers the install when one is found", () => {
    const onInstall = vi.fn();
    const host = render(
      <UpdateCheck state={available} onCheck={vi.fn()} onInstall={onInstall} />,
    );
    expect(host.textContent).toContain("Readmax 9.9.9 is available.");
    const install = [...host.querySelectorAll("button")].find((b) =>
      b.textContent?.startsWith("Install"),
    );
    act(() => install!.click());
    expect(onInstall).toHaveBeenCalledOnce();
  });
});
