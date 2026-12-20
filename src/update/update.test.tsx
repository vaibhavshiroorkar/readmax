// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { updateSnack } from "./updateSnack";
import { aboutHint, UpdateCheck, updateCard } from "./UpdateCheck";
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

  it("says a failure as an error, naming what failed", () => {
    const failed = (during: "check" | "install") =>
      updateSnack(
        { kind: "failed", during, message: "offline" },
        vi.fn(),
        vi.fn(),
      );
    expect(failed("check")).toMatchObject({
      text: "Could not check for updates: offline",
      tone: "error",
    });
    expect(failed("install")).toMatchObject({
      text: "Update failed: offline",
      tone: "error",
    });
  });

  it("asks for Android's install permission in one short line", () => {
    const snack = updateSnack(
      { kind: "permission", version: "9.9.9", install: available.install },
      vi.fn(),
      vi.fn(),
    );
    expect(snack?.text).toBe("Allow installs from Readmax, then tap Install.");
    expect(snack?.action?.label).toBe("Install");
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

const HOUR = 3_600_000;
const NOW = 1_800_000_000_000;

describe("updateCard", () => {
  const card = (state: UpdateState, checkedAt: number | null = NOW - HOUR) =>
    updateCard(state, "0.4.39", checkedAt, NOW, false);

  it("says up to date and when it last checked", () => {
    expect(card({ kind: "current" })).toEqual({
      title: "Readmax 0.4.39",
      line: "Up to date. Checked 1 hour ago.",
      button: { label: "Check", primary: false, busy: false },
    });
  });

  it("says when it never checked", () => {
    expect(card({ kind: "idle" }, null).line).toBe("Not checked yet.");
    expect(card({ kind: "idle" }).line).toBe("Checked 1 hour ago.");
  });

  it("keeps the button while checking, but disabled", () => {
    expect(card({ kind: "checking" })).toMatchObject({
      line: "Checking...",
      button: { label: "Check", busy: true },
    });
  });

  it("offers the install of a found version", () => {
    expect(card(available)).toEqual({
      title: "Version 9.9.9 available",
      line: "You have 0.4.39.",
      button: { label: "Install and restart", primary: true, busy: false },
    });
    expect(updateCard(available, "0.4.39", null, NOW, true).button?.label).toBe(
      "Download and install",
    );
  });

  it("shows the download without a button", () => {
    expect(card({ kind: "installing", version: "9.9.9", percent: 42 })).toEqual(
      { title: "Downloading 9.9.9", line: "42%", button: null },
    );
    expect(
      card({ kind: "installing", version: "9.9.9", percent: null }).line,
    ).toBe("Starting...");
  });

  it("walks through Android's install permission", () => {
    expect(
      card({
        kind: "permission",
        version: "9.9.9",
        install: available.install,
      }),
    ).toMatchObject({
      line: "Allow installs from Readmax, then tap Install.",
      button: { label: "Install", primary: true },
    });
    expect(card({ kind: "handedOff", version: "9.9.9" })).toEqual({
      title: "9.9.9 downloaded",
      line: "Tap Update in Android's prompt.",
      button: null,
    });
  });

  it("says a dev build does not update", () => {
    expect(card({ kind: "off" })).toEqual({
      title: "Readmax 0.4.39 (dev)",
      line: "Dev build: updates are off.",
      button: null,
    });
  });

  it("goes back to the last good line after a failure", () => {
    expect(
      card({ kind: "failed", during: "check", message: "offline" }),
    ).toEqual({
      title: "Readmax 0.4.39",
      line: "Checked 1 hour ago.",
      button: { label: "Check", primary: false, busy: false },
    });
  });
});

describe("aboutHint", () => {
  it("puts the version and the update news in the About row", () => {
    expect(aboutHint({ kind: "current" }, "0.4.39")).toBe("0.4.39, up to date");
    expect(aboutHint(available, "0.4.39")).toBe("Update: 9.9.9");
    expect(aboutHint({ kind: "idle" }, "0.4.39")).toBe("Version 0.4.39");
    expect(aboutHint({ kind: "idle" }, null)).toBe("Version and licences");
  });
});

describe("UpdateCheck", () => {
  it("checks on request", () => {
    const onCheck = vi.fn();
    const host = render(
      <UpdateCheck
        state={{ kind: "current" }}
        version="0.4.39"
        checkedAt={null}
        onCheck={onCheck}
        onInstall={vi.fn()}
      />,
    );
    expect(host.textContent).toContain("Readmax 0.4.39");
    const button = [...host.querySelectorAll("button")].find(
      (b) => b.textContent === "Check",
    );
    act(() => button!.click());
    expect(onCheck).toHaveBeenCalledOnce();
  });

  it("offers the install when one is found", () => {
    const onInstall = vi.fn();
    const host = render(
      <UpdateCheck
        state={available}
        version="0.4.39"
        checkedAt={null}
        onCheck={vi.fn()}
        onInstall={onInstall}
      />,
    );
    expect(host.textContent).toContain("Version 9.9.9 available");
    const install = [...host.querySelectorAll("button")].find((b) =>
      b.textContent?.startsWith("Install"),
    );
    act(() => install!.click());
    expect(onInstall).toHaveBeenCalledOnce();
  });
});
