// @vitest-environment jsdom
import { act, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSnackbar, useSnackFor, type Snackbar } from "./Snackbar";
import type { SnackInput } from "./snackStack";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = "";
});

let bar: Snackbar;

const grab = (b: Snackbar) => {
  bar = b;
};

function Host({ state }: { state?: SnackInput | null }) {
  const b = useSnackbar();
  useEffect(() => grab(b));
  useSnackFor(b, "state", state ?? null);
  return <div className="page">{b.element}</div>;
}

function render(state?: SnackInput | null) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  act(() => root.render(<Host state={state} />));
  return {
    host,
    rerender: (next: SnackInput | null) =>
      act(() => root.render(<Host state={next} />)),
  };
}

const shown = (host: HTMLElement) => host.querySelector(".snackbar");
const button = (host: HTMLElement, label: string) =>
  [...host.querySelectorAll("button")].find(
    (b) => b.textContent === label || b.getAttribute("aria-label") === label,
  );

describe("useSnackbar", () => {
  it("shows a note as a status and lets it go after a few seconds", () => {
    const { host } = render();
    act(() => void bar.show({ text: "Added Emma." }));
    expect(shown(host)?.getAttribute("role")).toBe("status");
    expect(shown(host)?.textContent).toContain("Added Emma.");
    act(() => vi.advanceTimersByTime(6000));
    expect(shown(host)).toBeNull();
  });

  it("keeps an error as an alert until closed", () => {
    const { host } = render();
    act(() => void bar.show({ text: "Could not add.", tone: "error" }));
    act(() => vi.advanceTimersByTime(60_000));
    expect(shown(host)?.getAttribute("role")).toBe("alert");
    act(() => button(host, "Dismiss")!.click());
    expect(shown(host)).toBeNull();
  });

  it("shows the newest message, and the one below once it goes", () => {
    const { host } = render();
    act(() => void bar.show({ text: "Failed.", tone: "error" }));
    act(() => void bar.show({ text: "Added." }));
    expect(shown(host)?.textContent).toContain("Added.");
    act(() => vi.advanceTimersByTime(6000));
    expect(shown(host)?.textContent).toContain("Failed.");
  });

  it("runs its one button and closes", () => {
    const run = vi.fn();
    const { host } = render();
    act(
      () => void bar.show({ text: "Moved.", action: { label: "Undo", run } }),
    );
    act(() => button(host, "Undo")!.click());
    expect(run).toHaveBeenCalledOnce();
    expect(shown(host)).toBeNull();
  });
});

describe("useSnackFor", () => {
  it("follows a state: shows it, keeps it, and takes it away", () => {
    const onClose = vi.fn();
    const { host, rerender } = render({
      text: "Readmax 9.9.9 is available.",
      sticky: true,
      onClose,
    });
    expect(shown(host)?.textContent).toContain("9.9.9");
    rerender({ text: "Downloading update: 40%", sticky: true, onClose });
    expect(shown(host)?.textContent).toContain("40%");
    rerender(null);
    expect(shown(host)).toBeNull();
  });

  it("calls the state's close when the user closes it, once", () => {
    const onClose = vi.fn();
    const { host, rerender } = render({
      text: "Sync moved you.",
      onClose,
      sticky: true,
    });
    act(() => button(host, "Dismiss")!.click());
    expect(onClose).toHaveBeenCalledOnce();
    // The same state again does not bring it back.
    rerender({ text: "Sync moved you.", onClose, sticky: true });
    expect(shown(host)).toBeNull();
  });
});
