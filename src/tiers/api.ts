// Typed calls into the Rust tier list commands (src-tauri/src/tiers.rs).
import { invoke } from "@tauri-apps/api/core";
import { organize } from "../library/library";
import type { TierList, Tiers } from "./tiers";

export const tierLists = (): Promise<Tiers> => invoke("tier_lists");
export const createTierList = (name: string): Promise<TierList> =>
  organize("create_tier_list", { name });
export const renameTierList = (id: string, name: string): Promise<void> =>
  organize("rename_tier_list", { id, name });
/** Renames or recolours one row. What is left out stays as it is. */
export const changeTierRow = (
  id: string,
  row: number,
  { name, colour }: { name?: string; colour?: number },
): Promise<void> =>
  organize("change_tier_row", {
    id,
    row,
    name: name ?? null,
    colour: colour ?? null,
  });
export const deleteTierList = (id: string): Promise<void> =>
  organize("delete_tier_list", { id });
/** Puts books at the end of Not ranked. Resolves to how many were new. */
export const addToTierList = (id: string, hashes: string[]): Promise<number> =>
  organize("add_to_tier_list", { id, hashes });
/** Moves a book to a row (null: not ranked), in front of the book `before`
 *  or, with null, to the end. */
export const placeTierBook = (
  id: string,
  hash: string,
  row: number | null,
  before: string | null,
): Promise<void> => organize("place_tier_book", { id, hash, row, before });
export const removeFromTierList = (id: string, hash: string): Promise<void> =>
  organize("remove_from_tier_list", { id, hash });
