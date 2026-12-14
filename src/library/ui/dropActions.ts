// What a drop changes in the store. The plans come from ../drag.ts; the
// hook that reads the pointer is useBookDrag.ts.
import {
  dropMessage,
  tileMessage,
  type DropPlan,
  type TilePlan,
} from "../drag";
import { findGroup, type GroupNode } from "../groupTree";
import {
  changeShelves,
  createShelf,
  orderGroups,
  renameGroup,
} from "../library";
import { placeBook } from "../query";
import type { RunChange } from "./GroupMenu";

/** A group implied by its subgroups gets its own row, as in the picker. */
async function idOf(tree: GroupNode[], path: string): Promise<number> {
  const known = findGroup(tree, path)?.shelf;
  return known ? known.id : (await createShelf(path)).id;
}

/** Books into a group, a new group, or up a level. A new group gets its
 *  default name at once; holding its tile renames it. */
export function dropBooks(
  plan: DropPlan,
  tree: GroupNode[],
  run: RunChange,
  title: (hash: string) => string,
) {
  run(
    async () => {
      const to =
        plan.to === null
          ? null
          : plan.fresh
            ? (await createShelf(plan.to)).id
            : await idOf(tree, plan.to);
      await changeShelves(plan.hashes, to, plan.from?.shelf?.id ?? null);
    },
    dropMessage(plan, title),
  );
}

/** A group into another group, or up a level: a rename of its path. */
export function dropTile(plan: TilePlan, run: RunChange) {
  run(() => renameGroup(plan.path, plan.to), tileMessage(plan));
}

/** A group moved before or after a sibling. Every sibling is placed, so
 *  the order stays as shown even for groups never placed before. */
export function orderTile(
  siblings: GroupNode[],
  tree: GroupNode[],
  path: string,
  target: string,
  after: boolean,
  run: RunChange,
) {
  const order = siblings.map((n) => n.path);
  const next = placeBook(order, path, target, after);
  if (next === order) return;
  run(async () => {
    const ids: number[] = [];
    for (const p of next) ids.push(await idOf(tree, p));
    await orderGroups(ids);
  }, "");
}
