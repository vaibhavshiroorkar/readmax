// What a drop changes in the store. The plans come from ../drag.ts; the
// hook that reads the pointer is useBookDrag.ts.
import {
  dropMessage,
  tileMessage,
  type DropPlan,
  type TilePlan,
} from "../drag";
import { findGroup, type GroupNode } from "../groupTree";
import type { Organizer } from "../organizer";
import { placeBook } from "../query";
import type { RunChange } from "./GroupMenu";

/** A group implied by its subgroups gets its own row, as in the picker. */
async function idOf(
  org: Organizer,
  tree: GroupNode[],
  path: string,
): Promise<number> {
  const known = findGroup(tree, path)?.shelf;
  return known ? known.id : (await org.createShelf(path)).id;
}

/** Books into a group, a new group, or up a level. A new group gets its
 *  default name at once; holding its tile renames it. */
export function dropBooks(
  org: Organizer,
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
            ? (await org.createShelf(plan.to)).id
            : await idOf(org, tree, plan.to);
      await org.changeShelves(plan.hashes, to, plan.from?.shelf?.id ?? null);
    },
    dropMessage(plan, title),
  );
}

/** A group into another group, or up a level: a rename of its path. */
export function dropTile(org: Organizer, plan: TilePlan, run: RunChange) {
  run(() => org.renameGroup(plan.path, plan.to), tileMessage(plan));
}

/** A group moved before or after a sibling. Every sibling is placed, so
 *  the order stays as shown even for groups never placed before. */
export function orderTile(
  org: Organizer,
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
    for (const p of next) ids.push(await idOf(org, tree, p));
    await org.orderGroups(ids);
  }, "");
}
