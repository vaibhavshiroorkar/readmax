// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { addPlace, deletePlace, savePlaces } from "../places";
import { getPlaces, resetPlacesStore } from "../placesStore";
import type { View } from "../query";
import { Sidebar } from "./Sidebar";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  document.body.innerHTML = "";
  localStorage.clear();
  resetPlacesStore();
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

  // "Let add a place be it's own section like Library or All books is".
  it("lists the user's places under their own names and opens them", () => {
    const places = addPlace([], "Anime", 1);
    savePlaces(places);
    const { labels, button, onView } = show({ kind: "all" });
    expect(labels).toContain("Anime");
    expect(labels).toContain("Add a place");
    act(() => button("Anime").click());
    expect(onView).toHaveBeenCalledWith({ kind: "place", id: places[0].id });
  });

  it("marks the place on screen, also inside one of its groups, not All books", () => {
    const [p] = addPlace([], "Anime", 1);
    savePlaces([p]);
    const { button } = show({ kind: "group", path: "NHK", place: p.id });
    expect(button("Anime").getAttribute("aria-current")).toBe("page");
    expect(button("All books").getAttribute("aria-current")).toBeNull();
  });

  it("hides a deleted place", () => {
    const [p] = addPlace([], "Gone", 1);
    savePlaces(deletePlace([p], p.id, 2));
    expect(show({ kind: "all" }).labels).not.toContain("Gone");
  });

  it("asks only for a name, then opens the new place", () => {
    const { host, button, onView } = show({ kind: "all" });
    act(() => button("Add a place").click());
    const input = document.querySelector<HTMLInputElement>(
      'input[aria-label="Place name"]',
    )!;
    expect(input).not.toBeNull();
    act(() => {
      const set = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )!.set!;
      set.call(input, "Self help");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    act(() => input.form!.requestSubmit());
    const [made] = getPlaces();
    expect(made.name).toBe("Self help");
    expect(onView).toHaveBeenLastCalledWith({ kind: "place", id: made.id });
    expect(host).toBeTruthy();
  });
});
