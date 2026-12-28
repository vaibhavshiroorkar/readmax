// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { book, shelf, titles } from "../testing";
import type { LibraryState } from "../useLibrary";
import { useLibraryView, type LibraryView } from "./useLibraryView";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => localStorage.clear());

/** The library view over a favourite in a group, a loose one and a book that
 *  is none. */
function show() {
  const lib = {
    books: [
      book({ title: "Dune", favourite: true, shelves: [1], tags: ["sand"] }),
      book({ title: "Emma", favourite: true }),
      book({ title: "Dubliners" }),
    ],
    shelves: [shelf(1, "Fiction")],
    folders: [],
  } as unknown as LibraryState;
  const at: { lv: LibraryView } = { lv: null! };
  function Probe() {
    at.lv = useLibraryView(lib, vi.fn());
    return null;
  }
  act(() => createRoot(document.createElement("div")).render(<Probe />));
  act(() => at.lv.setSort("title"));
  return at;
}

it("Favourites lists every favourite, the grouped ones too, without tiles", () => {
  const at = show();
  act(() => at.lv.setView({ kind: "favourites" }));
  expect(at.lv.title).toBe("Favourites");
  expect(titles(at.lv.shown)).toEqual(["Dune", "Emma"]);
  expect(at.lv.tiles).toEqual([]);
});

it("Search and Section by stay within the favourites", () => {
  const at = show();
  act(() => at.lv.setView({ kind: "favourites" }));
  act(() => at.lv.setSearch("du"));
  expect(titles(at.lv.shown)).toEqual(["Dune"]);
  act(() => at.lv.setSearch(""));
  act(() => at.lv.setSectionBy("tags"));
  expect(at.lv.sections?.flatMap((s) => titles(s.books)).sort()).toEqual([
    "Dune",
    "Emma",
  ]);
});
