import { describe, expect, it } from "vitest";
import { groupTree } from "./groupTree";
import {
  addPlace,
  addToPlace,
  deletePlace,
  livePlaces,
  loadPlaces,
  mergePlaces,
  placeBooks,
  placeGroups,
  removeFromPlace,
  renameGroupInPlaces,
  renamePlace,
  savePlaces,
  type Place,
} from "./places";
import { book, shelf } from "./testing";

// The user (2026-12-16): "Let add a place be it's own section like Library
// or All books is, so we can add tiles like nhk and self improvement inside
// it", "All books ... is the main library which shows everything, we can
// make sub libraries to categorize", and "Also sync them".
describe("places as sub-libraries", () => {
  const tree = groupTree([
    shelf(1, "NHK"),
    shelf(2, "Self improvement"),
    shelf(3, "Anime/Frieren"),
  ]);

  it("starts empty, with only the name the user gave", () => {
    const [p] = addPlace([], "Anime", 10);
    expect(p).toMatchObject({ name: "Anime", groups: [], books: [] });
    expect(p.updatedAt).toBe(10);
  });

  it("lists groups and books from the library, each once", () => {
    let places = addPlace([], "Anime", 1);
    const id = places[0].id;
    places = addToPlace(places, id, { groups: ["NHK"], books: ["h1"] }, 2);
    places = addToPlace(places, id, { groups: ["nhk", "Anime/Frieren"] }, 3);
    expect(places[0].groups).toEqual(["NHK", "Anime/Frieren"]);
    expect(places[0].books).toEqual(["h1"]);
    expect(placeGroups(places[0], tree).map((n) => n.path)).toEqual([
      "NHK",
      "Anime/Frieren",
    ]);
    places = removeFromPlace(places, id, { groups: ["NHK"], books: ["h1"] }, 4);
    expect(places[0]).toMatchObject({
      groups: ["Anime/Frieren"],
      books: [],
      updatedAt: 4,
    });
  });

  it("shows nothing for a group this device does not have", () => {
    const [p] = addToPlace(addPlace([], "A", 1), "", { groups: ["Gone"] }, 2);
    expect(placeGroups({ ...p, groups: ["Gone"] }, tree)).toEqual([]);
  });

  it("searches the books in its groups too", () => {
    const dune = book({ title: "Dune" });
    const ln = book({ title: "Frieren 1", shelves: [3] });
    const other = book({ title: "Other", shelves: [1] });
    const p: Place = {
      ...addPlace([], "Anime", 1)[0],
      groups: ["Anime/Frieren"],
      books: [dune.hash],
    };
    const all = [dune, ln, other];
    expect(placeBooks(p, tree, all, false)).toEqual([dune]);
    expect(placeBooks(p, tree, all, true)).toEqual([dune, ln]);
  });

  it("follows a group through a rename or a move", () => {
    const p: Place = {
      ...addPlace([], "Anime", 1)[0],
      groups: ["Anime", "Anime/Frieren", "NHK"],
    };
    const [moved] = renameGroupInPlaces([p], "anime", "Shows/Anime", 5);
    expect(moved.groups).toEqual(["Shows/Anime", "Shows/Anime/Frieren", "NHK"]);
    expect(moved.updatedAt).toBe(5);
    const [same] = renameGroupInPlaces([p], "Other", "X", 6);
    expect(same).toBe(p);
  });

  it("keeps a deleted place as a marker, out of the menu", () => {
    let places = addPlace([], "Anime", 1);
    places = renamePlace(places, places[0].id, "Shows", 2);
    places = deletePlace(places, places[0].id, 3);
    expect(places[0]).toMatchObject({ name: "Shows", deleted: true });
    expect(livePlaces(places)).toEqual([]);
  });

  it("merges copies from other devices: the newest wins, a tie keeps ours", () => {
    const [p] = addPlace([], "Anime", 1);
    const ours = { ...p, name: "Ours", updatedAt: 5 };
    const newer = { ...p, name: "Theirs", updatedAt: 9 };
    const tie = { ...p, name: "Tie", updatedAt: 5 };
    const [q] = addPlace([], "Books", 2);
    expect(mergePlaces([ours], [newer])[0].name).toBe("Theirs");
    expect(mergePlaces([ours], [tie])[0].name).toBe("Ours");
    expect(mergePlaces([ours], [q]).map((x) => x.name)).toEqual([
      "Ours",
      "Books",
    ]);
  });

  it("turns a 0.4.31 place into one holding its group", () => {
    const storage = new Map<string, string>();
    const s = {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => void storage.set(k, v),
    } as Storage;
    s.setItem(
      "readmax.places",
      JSON.stringify([{ id: "x", name: "Subaru", shelf: 1, path: "NHK" }]),
    );
    const [p] = loadPlaces(s);
    expect(p).toMatchObject({ name: "Subaru", groups: ["NHK"], books: [] });
    // Kept at once: a new id on every launch would sync a copy each time.
    expect(loadPlaces(s)[0].id).toBe(p.id);
    savePlaces([], s);
    expect(loadPlaces(s)).toEqual([]);
  });
});
