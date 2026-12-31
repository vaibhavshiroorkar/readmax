// Tier lists as the page and sync hold them (Rust: store/tiers.rs).

export interface TierRow {
  /** What a book's `row` names, so a new name moves no book. */
  id: number;
  name: string;
  /** 1 to 8, a place in the palette (tiers.css). */
  colour: number;
}

export interface TierList {
  /** The same on every device; two lists may share a name. */
  id: string;
  name: string;
  rows: TierRow[];
}

export interface TierBook {
  list: string;
  hash: string;
  /** A row's id; null: not ranked. */
  row: number | null;
  /** Orders the books of one row. Whole numbers. */
  spot: number;
  /** As noted when the book was added or moved: shown once it has left the
   *  library. */
  title: string;
  author: string | null;
}

/** Every list by name, every entry in the order its row shows it. */
export interface Tiers {
  lists: TierList[];
  books: TierBook[];
}
