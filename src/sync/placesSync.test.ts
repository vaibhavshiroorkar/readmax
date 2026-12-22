import { describe, expect, it } from "vitest";
import {
  addPlace,
  livePlaces,
  mergePlaces,
  orderPlaces,
  renamePlace,
  setPlaceIcon,
  type Place,
} from "../library/places";
import type { Direction } from "./direction";
import type { DriveFile } from "./drive";
import { placesFileName, syncPlaces, type PlacesDrive } from "./placesSync";

/** A Drive app-data folder in memory. */
function fakeDrive() {
  const files = new Map<string, DriveFile & { body: string }>();
  let n = 0;
  const drive: PlacesDrive = {
    listFiles: (_t, prefix) =>
      Promise.resolve(
        [...files.values()].filter((f) => f.name.includes(prefix)),
      ),
    download: (_t, id) => Promise.resolve(files.get(id)!.body),
    create: (_t, name, body) => {
      const id = `f${++n}`;
      files.set(id, { id, name, body, modifiedTime: String(n) });
      return Promise.resolve(id);
    },
    update: (_t, id, body) => {
      const f = files.get(id)!;
      files.set(id, { ...f, body, modifiedTime: String(++n) });
      return Promise.resolve();
    },
  };
  return { drive, files };
}

/** One device: its places and its sync state. */
function device(name: string, drive: PlacesDrive, direction?: Direction) {
  const store = new Map<string, string>();
  const state = { places: [] as Place[] };
  const self = {
    state,
    direction,
    sync: () =>
      syncPlaces({
        token: "t",
        drive,
        device: name,
        direction: self.direction,
        storage: {
          getItem: (k) => store.get(k) ?? null,
          setItem: (k, v) => void store.set(k, v),
        },
        apply: (remote) =>
          (state.places = mergePlaces(state.places, ...remote)),
      }),
  };
  return self;
}

const gone = (places: Place[], at: number) =>
  places.map((p) => ({ ...p, deleted: true, updatedAt: at }));

describe("a direction change and deleted places", () => {
  async function two() {
    const { drive } = fakeDrive();
    const pc = device("pc", drive);
    const phone = device("phone", drive);
    pc.state.places = addPlace([], "Anime", 1);
    await pc.sync();
    await phone.sync();
    const live = () =>
      [pc, phone].map((d) => livePlaces(d.state.places).map((p) => p.name));
    return { pc, phone, live };
  }

  it("brings back a place deleted while this device only got", async () => {
    const { pc, phone, live } = await two();
    phone.direction = "receive";
    await phone.sync();
    phone.state.places = gone(phone.state.places, 50);
    await phone.sync();
    phone.direction = "both";
    await phone.sync();
    await pc.sync();
    expect(live()).toEqual([["Anime"], ["Anime"]]);
    // Deleted again, both ways: it goes everywhere.
    phone.state.places = gone(phone.state.places, 90);
    await phone.sync();
    await pc.sync();
    expect(live()).toEqual([[], []]);
  });

  it("keeps a place others deleted while this device only sent", async () => {
    const { pc, phone, live } = await two();
    phone.direction = "send";
    await phone.sync();
    pc.state.places = gone(pc.state.places, 50);
    await pc.sync();
    await phone.sync();
    phone.direction = "both";
    await phone.sync();
    await pc.sync();
    expect(live()).toEqual([["Anime"], ["Anime"]]);
  });

  it("does not bring back a place whose delete was sent before", async () => {
    const { phone } = await two();
    phone.state.places = gone(phone.state.places, 50);
    await phone.sync();
    // The PC has not synced since: its list still has the place.
    phone.direction = "receive";
    await phone.sync();
    phone.direction = "both";
    await phone.sync();
    expect(livePlaces(phone.state.places)).toEqual([]);
  });
});

describe("syncPlaces", () => {
  it("brings a place made on the PC to the phone, and a rename back", async () => {
    const { drive, files } = fakeDrive();
    const pc = device("pc", drive);
    const phone = device("phone", drive);
    pc.state.places = addPlace([], "Anime", 1);
    await pc.sync();
    await phone.sync();
    expect(phone.state.places.map((p) => p.name)).toEqual(["Anime"]);

    const id = phone.state.places[0].id;
    phone.state.places = renamePlace(phone.state.places, id, "Shows", 2);
    await phone.sync();
    await pc.sync();
    expect(pc.state.places[0].name).toBe("Shows");
    expect([...files.values()].map((f) => f.name).sort()).toEqual([
      placesFileName("pc"),
      placesFileName("phone"),
    ]);
  });

  it("carries the menu order and an icon, beside an edit made meanwhile", async () => {
    const { drive } = fakeDrive();
    const pc = device("pc", drive);
    const phone = device("phone", drive);
    pc.state.places = addPlace(addPlace([], "Anime", 1), "Work", 2);
    await pc.sync();
    await phone.sync();

    const [anime, work] = pc.state.places.map((p) => p.id);
    phone.state.places = orderPlaces(phone.state.places, [work, anime], 20);
    pc.state.places = setPlaceIcon(pc.state.places, anime, "star", 10);
    await phone.sync();
    await pc.sync();
    await phone.sync();
    for (const d of [pc, phone])
      expect(livePlaces(d.state.places).map((p) => [p.name, p.icon])).toEqual([
        ["Work", undefined],
        ["Anime", "star"],
      ]);
  });

  it("writes nothing while there is nothing to share or nothing changed", async () => {
    const { drive, files } = fakeDrive();
    const pc = device("pc", drive);
    await pc.sync();
    expect(files.size).toBe(0);
    pc.state.places = addPlace([], "Anime", 1);
    await pc.sync();
    const [file] = files.values();
    await pc.sync();
    expect([...files.values()][0].modifiedTime).toBe(file.modifiedTime);
  });
});

describe("syncPlaces, one direction", () => {
  it("send only: shares its places, takes none", async () => {
    const { drive } = fakeDrive();
    const pc = device("pc", drive);
    const phone = device("phone", drive, "send");
    pc.state.places = addPlace([], "Anime", 1);
    phone.state.places = addPlace([], "Comics", 2);
    await pc.sync();
    await phone.sync();
    await pc.sync();
    expect(phone.state.places.map((p) => p.name)).toEqual(["Comics"]);
    expect(pc.state.places.map((p) => p.name).sort()).toEqual([
      "Anime",
      "Comics",
    ]);
  });

  it("receive only: takes the places, writes no file", async () => {
    const { drive, files } = fakeDrive();
    const pc = device("pc", drive);
    const phone = device("phone", drive, "receive");
    pc.state.places = addPlace([], "Anime", 1);
    phone.state.places = addPlace([], "Comics", 2);
    await pc.sync();
    await phone.sync();
    expect(phone.state.places.map((p) => p.name).sort()).toEqual([
      "Anime",
      "Comics",
    ]);
    expect([...files.values()].map((f) => f.name)).toEqual([
      placesFileName("pc"),
    ]);
  });
});
