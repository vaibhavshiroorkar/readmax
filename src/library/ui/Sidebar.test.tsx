// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { View } from "../query";
import { Sidebar } from "./Sidebar";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  document.body.innerHTML = "";
});

function show(view: View, onView = vi.fn()) {
  const host = document.createElement("div");
  document.body.append(host);
  act(() => {
    createRoot(host).render(
      <Sidebar
        books={[]}
        view={view}
        progress={null}
        open
        onClose={() => undefined}
        onView={onView}
      />,
    );
  });
  const labels = [...host.querySelectorAll(".side-label")].map(
    (el) => el.textContent,
  );
  const button = (label: string) =>
    [...host.querySelectorAll<HTMLButtonElement>(".side-item")].find(
      (b) => b.textContent === label,
    )!;
  return { labels, button, onView };
}

describe("Sidebar", () => {
  it("puts Settings directly above Account, and Folders and rules in neither", () => {
    const { labels } = show({ kind: "all" });
    expect(labels.slice(-2)).toEqual(["Settings", "Account"]);
    expect(labels).not.toContain("Folders and rules");
  });

  it("opens the settings list and the account page", () => {
    const { button, onView } = show({ kind: "all" });
    act(() => button("Settings").click());
    act(() => button("Account").click());
    expect(onView.mock.calls).toEqual([
      [{ kind: "settings" }],
      [{ kind: "settings", category: "account" }],
    ]);
  });

  it("marks Settings, not Account, on a settings category", () => {
    const { button } = show({ kind: "settings", category: "folders" });
    expect(button("Settings").getAttribute("aria-current")).toBe("page");
    expect(button("Account").getAttribute("aria-current")).toBeNull();
  });
});
