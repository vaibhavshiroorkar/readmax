// Dragging a book onto a book, a group tile or the "Move up a level" bar,
// and a group tile onto a tile, a parent level or that bar. The rules live
// in ../drag.ts, the pointer and the moving cover in dragSession.ts.
import { useEffect, useRef, useState } from "react";
import { bookDrop, dropPlan, tileDrop, type Target } from "../drag";
import type { GroupNode } from "../groupTree";
import type { Organizer } from "../organizer";
import { startDragSession, type Spot } from "./dragSession";
import { dropBooks, dropTile, orderTile } from "./dropActions";
import type { RunChange } from "./GroupMenu";

interface Options {
  /** False while searching or selecting, and in groupings from metadata. */
  enabled: boolean;
  /** The opened group, or null at the top level. */
  from: GroupNode | null;
  tree: GroupNode[];
  reorder?: (hash: string, target: string, after: boolean) => void;
  title: (hash: string) => string;
  onSelect: (hash: string) => void;
  /** A tile held still on the phone: its options. */
  onTileMenu: (path: string) => void;
  run: RunChange;
  /** Where drops land: the library's groups, or a place's own. */
  org: Organizer;
}

export interface BookDrag {
  /** What is being dragged, if anything: the up bar shows. */
  dragging: "book" | "tile" | null;
}

interface LibrarySpot extends Spot {
  target: Target;
}

const DROP_TARGETS = "[data-book], [data-group], [data-drop-up]";

const hashOf = (source: HTMLElement) => source.dataset.book ?? "";
/** The group being dragged, when the source is a tile. */
const tileOf = (source: HTMLElement) => source.dataset.tile;

/** `reorders`: the books here have an order set by hand. */
function hit(
  source: HTMLElement,
  x: number,
  y: number,
  reorders: boolean,
): LibrarySpot | null {
  const el = document
    .elementFromPoint(x, y)
    ?.closest<HTMLElement>(DROP_TARGETS);
  if (!el) return null;
  const tile = tileOf(source);
  if (el.dataset.dropUp !== undefined) return { el, target: { kind: "up" } };
  if (el.dataset.group) {
    const target = { kind: "group", path: el.dataset.group } as const;
    // A book goes into the whole tile, and anything into a path level.
    if (tile === undefined || el.dataset.tile === undefined)
      return { el, target };
    // A tile on a tile: the middle nests it, the edges order it.
    const cover = el.querySelector(".book-cover");
    // With sections, the same group can have a tile in each of them.
    if (el.dataset.tile === tile || !cover) return null;
    const zone = bookDrop(cover.getBoundingClientRect(), x, y, true);
    return zone === "group"
      ? { el, target }
      : { el, target, after: zone === "after" };
  }
  // A group dropped on a book does nothing.
  if (tile !== undefined) return null;
  const cover = el.querySelector(".book-cover");
  const other = el.dataset.book;
  if (!cover || !other || other === hashOf(source)) return null;
  // Manual order moves a book only within its own section.
  const manual =
    reorders &&
    source.closest("[data-book-section]") === el.closest("[data-book-section]");
  const zone = bookDrop(cover.getBoundingClientRect(), x, y, manual);
  if (!zone) return null;
  const target = { kind: "book", hash: other } as const;
  return zone === "group"
    ? { el, target }
    : { el, target, after: zone === "after" };
}

function drop(source: HTMLElement, { target, after }: LibrarySpot, o: Options) {
  const hash = hashOf(source);
  const path = tileOf(source);
  if (path === undefined) {
    if (target.kind === "book" && after !== undefined)
      o.reorder?.(hash, target.hash, after);
    else {
      const plan = dropPlan(hash, o.from, target, o.tree);
      if (plan) dropBooks(o.org, plan, o.tree, o.run, o.title);
    }
  } else if (target.kind === "group" && after !== undefined) {
    const siblings = o.from ? o.from.children : o.tree;
    orderTile(o.org, siblings, o.tree, path, target.path, after, o.run);
  } else {
    const plan = tileDrop(path, o.from, target);
    if (plan) dropTile(o.org, plan, o.run);
  }
}

export function useBookDrag(options: Options): BookDrag {
  const [dragging, setDragging] = useState<BookDrag["dragging"]>(null);
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });

  useEffect(() => {
    if (!options.enabled) return;
    return startDragSession<LibrarySpot>({
      sources: ".lib-main [data-book], .lib-main [data-tile]",
      // A tile's whole mosaic; it comes before the covers inside it.
      cover: (source) => source.querySelector(".group-mosaic, .cover"),
      copyScale: 0.7,
      hit: (source, x, y) =>
        hit(source, x, y, latest.current.reorder !== undefined),
      edges: () => {
        const bar = document.querySelector("[data-drop-up]");
        return {
          top: bar?.getBoundingClientRect().bottom ?? 0,
          bottom: window.innerHeight,
        };
      },
      landing: (source, spot) => ({
        box: (spot?.el ?? source)
          .querySelector(".group-mosaic, .book-cover")
          ?.getBoundingClientRect(),
        // Into the target small, as if put inside.
        scale: spot ? 0.35 : undefined,
      }),
      onDragging: (source) =>
        setDragging(source && (tileOf(source) === undefined ? "book" : "tile")),
      onHeld: (source) => {
        const path = tileOf(source);
        if (path === undefined) latest.current.onSelect(hashOf(source));
        else latest.current.onTileMenu(path);
      },
      onDrop: (source, spot) => drop(source, spot, latest.current),
    });
  }, [options.enabled]);

  return { dragging };
}
