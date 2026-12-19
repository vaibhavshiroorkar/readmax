// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { bookSections } from "../grouping";
import { groupTiles, groupTree } from "../groupTree";
import { book, shelf } from "../testing";
import { BookViews } from "./BookViews";
import type { LibraryView } from "./useLibraryView";

// jsdom has no ResizeObserver (the grid's motion watches its size).
vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    disconnect() {}
  },
);

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  document.body.innerHTML = "";
});

it("shows a group tile inside its section, and an empty group above", () => {
  const loose = book({ title: "Loose", tags: ["Light Novels"] });
  const vol = book({ title: "Vol 1", tags: ["Light Novels"], shelves: [1] });
  const tree = groupTree([shelf(1, "Re:Zero"), shelf(2, "Empty")]);
  const tiles = groupTiles(tree, [loose, vol]);
  const lv = {
    books: [loose, vol],
    view: { kind: "all" },
    node: null,
    tree,
    search: "",
    sort: "manual",
    reorder: vi.fn(),
    openGroup: vi.fn(),
    shown: [loose],
    tiles,
    looseTiles: tiles.filter((t) => t.count === 0),
    sections: bookSections([loose], "tags", [], tiles),
    visible: [loose.hash],
  } as unknown as LibraryView;
  const host = document.createElement("div");
  document.body.append(host);
  act(() => {
    createRoot(host).render(
      <BookViews
        lv={lv}
        dir={{ cached: "", custom: "" }}
        onOpen={vi.fn()}
        onDetails={vi.fn()}
        selected={new Set()}
        onSelect={vi.fn()}
        onGroupMenu={vi.fn()}
        run={vi.fn()}
      />,
    );
  });
  const section = host.querySelector('section[aria-label="Light Novels"]');
  expect(section?.querySelector('[data-tile="Re:Zero"]')).not.toBeNull();
  const empty = host.querySelector('[data-tile="Empty"]');
  expect(empty).not.toBeNull();
  expect(empty?.closest("section")).toBeNull();
  expect(host.querySelectorAll('[data-tile="Re:Zero"]')).toHaveLength(1);
});
