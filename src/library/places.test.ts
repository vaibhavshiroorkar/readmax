import { describe, expect, it } from "vitest";
import {
  addPlace,
  deletePlace,
  livePlaces,
  loadPlaces,
  mergePlaces,
  renamePlace,
  savePlaces,
} from "./places";

// The user (2026-12-16): "Let add a place be it's own section like Library
// or All books is, so we can add tiles like nhk and self improvement inside
// it", "All books ... is the main library which shows everything, we can
// make sub libraries to categorize", and "Also sync them".
describe("places as sub-libraries", () => {
  it("starts empty, with only the name the user gave", () => {
    const [p] = addPlace([], "Anime", 10);
    expect(p).toMatchObject({
      name: "Anime",
      groups: [],
      books: [],
      folders: [],
    });
    expect(p.updatedAt).toBe(10);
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
