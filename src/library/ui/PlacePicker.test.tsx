// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { groupTree } from "../groupTree";
import { addPlace, type Place } from "../places";
import { book, shelf } from "../testing";
import { PlacePicker } from "./PlacePicker";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  document.body.innerHTML = "";
});

const tree = groupTree([shelf(1, "NHK"), shelf(2, "Self improvement")]);
const dune = book({ title: "Dune" });
const atomic = book({ title: "Atomic Habits" });

function show(place: Place, books = [dune, atomic], withGroups = true) {
  const onDone = vi.fn();
  const host = document.createElement("div");
  document.body.append(host);
  act(() =>
    createRoot(host).render(
      <PlacePicker
        title={`Add to ${place.name}`}
        initial={place.books}
        tree={withGroups ? tree : null}
        books={books}
        leaving={false}
        onDone={onDone}
        onClose={vi.fn()}
      />,
    ),
  );
  const option = (label: string) =>
    [...document.querySelectorAll<HTMLButtonElement>(".sheet-option")].find(
      (b) => b.textContent === label,
    )!;
  const done = () =>
    [...document.querySelectorAll<HTMLButtonElement>("button")].find(
      (b) => b.textContent === "Done",
    )!;
  return { option, done, onDone };
}

// "allow to take from all library direction into these sections"
describe("From your library", () => {
  it("lists library groups to copy, and the place's own books ticked", () => {
    const place = { ...addPlace([], "Anime", 1)[0], books: [dune.hash] };
    const { option } = show(place);
    expect(option("NHK").getAttribute("aria-pressed")).toBe("false");
    expect(option("Dune").getAttribute("aria-pressed")).toBe("true");
    expect(option("Atomic Habits").getAttribute("aria-pressed")).toBe("false");
  });

  it("copies the ticked groups in and sets the top-level books", () => {
    const nhk = book({ title: "NHK 1", shelves: [1] });
    const place = { ...addPlace([], "Anime", 1)[0], books: [dune.hash] };
    const { option, done, onDone } = show(place, [dune, atomic, nhk]);
    act(() => option("NHK").click());
    act(() => option("Dune").click());
    act(() => option("Atomic Habits").click());
    act(() => done().click());
    expect(onDone).toHaveBeenCalledWith({
      folders: [{ path: "NHK", books: [nhk.hash] }],
      books: [atomic.hash],
    });
  });

  // The user (2026-12-22): "Ability to add from library inside groups as
  // well".
  it("offers books only for a group", () => {
    const place = { ...addPlace([], "Fiction", 1)[0], books: [dune.hash] };
    const { option } = show(place, [dune, atomic], false);
    expect(option("NHK")).toBeUndefined();
    expect(option("Dune").getAttribute("aria-pressed")).toBe("true");
    expect(document.body.textContent).not.toContain("Groups");
  });
});
