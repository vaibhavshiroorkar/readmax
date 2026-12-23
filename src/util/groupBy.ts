// Object.groupBy and Map.groupBy for WebViews before Chrome 117: foliate-js
// reads every EPUB's metadata with them.

function group<K, T>(
  items: Iterable<T>,
  key: (item: T, index: number) => K,
): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  let index = 0;
  for (const item of items) {
    const k = key(item, index++);
    const found = groups.get(k);
    if (found) found.push(item);
    else groups.set(k, [item]);
  }
  return groups;
}

type GroupsInto<Out> = {
  groupBy?: (
    items: Iterable<unknown>,
    key: (item: unknown, index: number) => unknown,
  ) => Out;
};

export function addGroupBy(object: object, map: object) {
  (map as GroupsInto<unknown>).groupBy ??= group;
  (object as GroupsInto<object>).groupBy ??= (items, key) => {
    // No prototype, as in the standard: a key can be "constructor".
    const out = Object.create(null) as Record<string, unknown[]>;
    for (const [k, list] of group(items, key)) out[String(k)] = list;
    return out;
  };
}
