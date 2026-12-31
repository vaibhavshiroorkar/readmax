// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { addPlace, deletePlace, livePlaces, savePlaces } from "../places";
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

function show(
  view: View,
  onView = vi.fn(),
  problems = 0,
  hasFavourites = false,
) {
  const host = document.createElement("div");
  document.body.append(host);
  act(() => {
    createRoot(host).render(
      <Sidebar
        problems={problems}
        hasFavourites={hasFavourites}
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

const sheetButton = (label: string) =>
  [...document.querySelectorAll<HTMLButtonElement>(".sheet button")].find(
    (b) => b.ariaLabel === label || b.textContent?.startsWith(label),
  )!;
const dialogs = () =>
  [...document.querySelectorAll(".sheet-layer:not(.leaving) .sheet")].map((d) =>
    d.getAttribute("aria-label"),
  );

describe("Sidebar", () => {
  it("always has Tier lists, right after the favourites", () => {
    expect(show({ kind: "all" }).labels.slice(0, 2)).toEqual([
      "All books",
      "Tier lists",
    ]);
    const { labels, button, onView } = show(
      { kind: "tiers", list: "l1" },
      undefined,
      0,
      true,
    );
    expect(labels.slice(1, 3)).toEqual(["Favourites", "Tier lists"]);
    expect(button("Tier lists").getAttribute("aria-current")).toBe("page");
    act(() => button("Tier lists").click());
    expect(onView).toHaveBeenCalledWith({ kind: "tiers" });
  });

  it("puts Settings directly above Account, and Folders in neither", () => {
    const { labels } = show({ kind: "all" });
    expect(labels.slice(-2)).toEqual(["Settings", "Account"]);
    expect(labels).not.toContain("Folders");
  });

  it("has one entry for the internet: catalogs are a part of that page", () => {
    const { labels } = show({ kind: "internet" });
    expect(labels).toContain("Internet");
    expect(labels).not.toContain("Catalog");
  });

  it("lists Favourites under All books once there is one", () => {
    expect(show({ kind: "all" }).labels).not.toContain("Favourites");
    const some = show({ kind: "all" }, vi.fn(), 0, true);
    expect(some.labels.slice(0, 2)).toEqual(["All books", "Favourites"]);
    act(() => some.button("Favourites").click());
    expect(some.onView).toHaveBeenCalledWith({ kind: "favourites" });
  });

  it("keeps Favourites while it is on screen, after the last one is out", () => {
    const { button } = show({ kind: "favourites" });
    expect(button("Favourites").getAttribute("aria-current")).toBe("page");
    expect(button("All books").getAttribute("aria-current")).toBeNull();
  });

  it("counts library problems on Settings, and only when there are some", () => {
    const { host, labels } = show({ kind: "all" });
    expect(host.querySelector(".count")).toBeNull();
    expect(labels).not.toContain("Missing files");
    expect(labels).not.toContain("Duplicates");
    const counted = show({ kind: "all" }, vi.fn(), 3).host;
    const count = counted.querySelector(".count");
    expect(count?.textContent).toBe("3");
    expect(count?.closest("button")?.textContent).toBe("Settings3");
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
    expect(labels).toContain("Customize");
    expect(labels).not.toContain("Add a place");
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
    act(() => button("Customize").click());
    act(() => sheetButton("Add a place").click());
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

// The user (2026-12-22): "instead of add, keep customize where we can choose
// to add, sort, etc?"
describe("Customize", () => {
  const names = () => livePlaces(getPlaces()).map((p) => p.name);
  function open() {
    let places = addPlace([], "Anime", 1);
    places = addPlace(places, "Growth", 2);
    savePlaces(addPlace(places, "Work", 3));
    const shown = show({ kind: "all" });
    act(() => shown.button("Customize").click());
    return shown;
  }
  const key = (el: Element, k: string) =>
    act(() => {
      el.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }));
    });

  it("moves a place with the arrow keys, keeping the handle in focus", () => {
    open();
    const handle = sheetButton("Move Anime, 1 of 3");
    act(() => handle.focus());
    key(handle, "ArrowDown");
    expect(names()).toEqual(["Growth", "Anime", "Work"]);
    const moved = sheetButton("Move Anime, 2 of 3");
    expect(document.activeElement).toBe(moved);
    key(moved, "ArrowUp");
    key(moved, "ArrowUp");
    expect(names()).toEqual(["Anime", "Growth", "Work"]);
  });

  it("moves a place by dragging its handle, saved on release", () => {
    open();
    const list = document.querySelector<HTMLElement>(".customize-list")!;
    // jsdom knows no active pointer to capture.
    list.setPointerCapture = () => undefined;
    list.getBoundingClientRect = () => ({ top: 100, height: 150 }) as DOMRect;
    const handle = sheetButton("Move Work, 3 of 3");
    const pointer = (type: string, clientY: number) =>
      act(() => {
        handle.dispatchEvent(new MouseEvent(type, { bubbles: true, clientY }));
      });
    pointer("pointerdown", 225);
    pointer("pointermove", 110);
    expect(names()).toEqual(["Anime", "Growth", "Work"]);
    expect(list.querySelector("li")?.textContent).toContain("Work");
    pointer("pointerup", 110);
    expect(names()).toEqual(["Work", "Anime", "Growth"]);
  });

  it("changes a place's icon and comes back to the list", () => {
    open();
    act(() => sheetButton("Options for Anime").click());
    act(() => sheetButton("Change icon").click());
    act(() => sheetButton("Star").click());
    expect(livePlaces(getPlaces())[0].icon).toBe("star");
    expect(dialogs()).toEqual(["Customize places"]);
  });

  it("removes a place and comes back to the list", () => {
    open();
    act(() => sheetButton("Options for Growth").click());
    act(() => sheetButton("Delete place").click());
    expect(names()).toEqual(["Anime", "Work"]);
    expect(dialogs()).toEqual(["Customize places"]);
  });
});
