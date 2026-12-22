import { describe, expect, it } from "vitest";
import {
  addPlace,
  deletePlace,
  livePlaces,
  loadPlaces,
  mergePlaces,
  orderPlaces,
  parsePlaces,
  renamePlace,
  savePlaces,
  setPlaceIcon,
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

// The user (2026-12-22): "option to sort the sub libs maybe instead of add,
// keep customize where we can choose to add, sort, etc?"
describe("the order of places", () => {
  const three = () => {
    let places = addPlace([], "A", 1);
    places = addPlace(places, "B", 2);
    return addPlace(places, "C", 3);
  };
  const names = (places: ReturnType<typeof three>) =>
    livePlaces(places).map((p) => p.name);
  const idsOf = (places: ReturnType<typeof three>, order: string) =>
    [...order].map((n) => places.find((p) => p.name === n)!.id);

  it("follows the order given; a place made later comes last", () => {
    let places = three();
    places = orderPlaces(places, idsOf(places, "CAB"), 10);
    expect(names(places)).toEqual(["C", "A", "B"]);
    expect(names(addPlace(places, "D", 11))).toEqual(["C", "A", "B", "D"]);
  });

  it("does not count as a change of what a place holds", () => {
    const places = three();
    const moved = orderPlaces(places, idsOf(places, "CBA"), 10);
    expect(moved.map((p) => p.updatedAt)).toEqual([1, 2, 3]);
  });

  it("merges apart from the rest: a reorder and an edit both survive", () => {
    const places = three();
    const phone = orderPlaces(places, idsOf(places, "CBA"), 20);
    const pc = renamePlace(places, places[0].id, "A2", 10);
    for (const merged of [mergePlaces(pc, phone), mergePlaces(phone, pc)])
      expect(names(merged)).toEqual(["C", "B", "A2"]);
  });

  it("takes the newest of two orders, whichever side it is on", () => {
    const places = three();
    const older = orderPlaces(places, idsOf(places, "BAC"), 10);
    const newer = orderPlaces(places, idsOf(places, "CAB"), 20);
    expect(names(mergePlaces(older, newer))).toEqual(["C", "A", "B"]);
    expect(names(mergePlaces(newer, older))).toEqual(["C", "A", "B"]);
  });
});

describe("a place's icon", () => {
  it("is part of the place, so the newest copy's icon wins", () => {
    const places = addPlace([], "Anime", 1);
    const starred = setPlaceIcon(places, places[0].id, "star", 5);
    expect(mergePlaces(places, starred)[0].icon).toBe("star");
  });

  it("drops a bad icon or position but keeps the place", () => {
    const [p] = addPlace([], "Anime", 1);
    const [read] = parsePlaces([{ ...p, icon: 7, position: "x", placedAt: 1 }]);
    expect(read.name).toBe("Anime");
    expect(read.icon).toBeUndefined();
    expect(read.position).toBeUndefined();
  });
});
