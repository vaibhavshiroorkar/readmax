import { describe, expect, it } from "vitest";
import { groupTree } from "./groupTree";
import {
  addPlace,
  loadPlaces,
  removePlace,
  renamePlace,
  resolvePlace,
  savePlaces,
} from "./places";
import { shelf } from "./testing";

// The user (2026-12-16): "allow for adding sections custom nameable places"
// in the side menu, below Internet. A place is a name the user picks for
// one of their groups.
describe("side menu places", () => {
  const tree = groupTree([
    shelf(1, "Light Novels"),
    shelf(2, "Light Novels/Re:Zero"),
  ]);

  it("adds a place for a group, named by the user", () => {
    const [place] = addPlace([], tree[0], "LN");
    expect(place.name).toBe("LN");
    expect(resolvePlace(place, tree)?.path).toBe("Light Novels");
  });

  it("follows its group through a rename", () => {
    const [place] = addPlace([], tree[0].children[0], "Re:Zero");
    const renamed = groupTree([
      shelf(1, "Light Novels"),
      shelf(2, "Light Novels/Subaru"),
    ]);
    expect(resolvePlace(place, renamed)?.path).toBe("Light Novels/Subaru");
  });

  it("finds nothing once its group is deleted", () => {
    const [place] = addPlace([], tree[0], "LN");
    expect(resolvePlace(place, groupTree([]))).toBeNull();
  });

  it("renames and removes a place", () => {
    const places = addPlace(
      addPlace([], tree[0], "A"),
      tree[0].children[0],
      "B",
    );
    const renamed = renamePlace(places, places[0].id, "Light novels");
    expect(renamed.map((p) => p.name)).toEqual(["Light novels", "B"]);
    expect(removePlace(renamed, places[1].id).map((p) => p.name)).toEqual([
      "Light novels",
    ]);
  });

  it("is kept between starts, and bad data reads as none", () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    } as Storage;
    const places = addPlace([], tree[0], "LN");
    savePlaces(places, storage);
    expect(loadPlaces(storage)).toEqual(places);
    store.set("readmax.places", "{not json");
    expect(loadPlaces(storage)).toEqual([]);
  });
});
