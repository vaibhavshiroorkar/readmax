// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { findGroup, groupTree } from "../groupTree";
import { savePlaces, addPlace } from "../places";
import type { View } from "../query";
import { shelf } from "../testing";
import { Sidebar } from "./Sidebar";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  document.body.innerHTML = "";
  localStorage.clear();
});

const tree = groupTree([shelf(1, "Light Novels"), shelf(2, "Classics")]);
const group = (path: string) => findGroup(tree, path)!;

function show(view: View, onView = vi.fn()) {
  const host = document.createElement("div");
  document.body.append(host);
  act(() => {
    createRoot(host).render(
      <Sidebar
        books={[]}
        tree={tree}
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
  return { host, labels, button, onView };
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

// The user (2026-12-16): "keep a divider below internet and allow for adding
// sections custom nameable places".
describe("Sidebar places", () => {
  it("has a divider right below Internet", () => {
    const { host } = show({ kind: "all" });
    const internet = [...host.querySelectorAll(".side-item")].find(
      (b) => b.textContent === "Internet",
    )!;
    expect(internet.closest("ul")?.nextElementSibling?.className).toBe(
      "side-divider",
    );
  });

  it("lists the user's places under their own names and opens their group", () => {
    savePlaces(addPlace([], group("Light Novels"), "LN"));
    const { labels, button, onView } = show({ kind: "all" });
    expect(labels).toContain("LN");
    expect(labels).toContain("Add a place");
    act(() => button("LN").click());
    expect(onView).toHaveBeenCalledWith({
      kind: "group",
      path: "Light Novels",
    });
  });

  it("marks the place of the group on screen", () => {
    savePlaces(addPlace([], group("Classics"), "Old books"));
    const { button } = show({ kind: "group", path: "Classics" });
    expect(button("Old books").getAttribute("aria-current")).toBe("page");
  });

  it("hides a place whose group is gone", () => {
    savePlaces(addPlace([], groupTree([shelf(9, "Gone")])[0], "Gone"));
    expect(show({ kind: "all" }).labels).not.toContain("Gone");
  });
});
