// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { updateSnack } from "./updateSnack";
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

describe("updateSnack", () => {
  it("offers the install and can be dismissed", () => {
    const onInstall = vi.fn();
    const onDismiss = vi.fn();
    const snack = updateSnack(available, onInstall, onDismiss);
    expect(snack?.text).toBe("Readmax 9.9.9 is available.");
    expect(snack?.sticky).toBe(true);
    snack?.action?.run();
    expect(onInstall).toHaveBeenCalledOnce();
    snack?.onClose?.();
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it("says a failure as an error", () => {
    const snack = updateSnack(
      { kind: "failed", message: "offline" },
      vi.fn(),
      vi.fn(),
    );
    expect(snack).toMatchObject({
      text: "Update failed: offline",
      tone: "error",
    });
  });

  it("stays out of the library while checking or up to date", () => {
    for (const state of [
      { kind: "idle" },
      { kind: "checking" },
      { kind: "current" },
      { kind: "off" },
    ] as UpdateState[])
      expect(updateSnack(state, vi.fn(), vi.fn())).toBeNull();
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
