import { describe, expect, it, vi } from "vitest";
import type { Direction } from "./direction";
import type { DriveFile } from "./drive";
import type { Snapshot } from "./registers";
import { syncSettings, type SettingsSyncDeps } from "./settingsSync";

/** A Drive app-data folder in memory, listing by name prefix. */
function fakeDrive() {
  const files: Record<string, { name: string; body: string; time: string }> =
    {};
  let clock = 0;
  return {
    files,
    listFiles: vi.fn(async (_t: string, prefix: string): Promise<DriveFile[]> =>
      Object.entries(files)
        .filter(([, f]) => f.name.startsWith(prefix))
        .map(([id, f]) => ({ id, name: f.name, modifiedTime: f.time })),
    ),
    download: vi.fn(async (_t: string, id: string) => files[id].body),
    create: vi.fn(async (_t: string, name: string, body: string) => {
      const id = `id-${name}`;
      files[id] = { name, body, time: `t${++clock}` };
      return id;
    }),
    update: vi.fn(async (_t: string, id: string, body: string) => {
      files[id] = { ...files[id], body, time: `t${++clock}` };
    }),
  };
}

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
}

/** A device whose settings live in memory, applied as prefs.ts does. */
function device(
  drive: ReturnType<typeof fakeDrive>,
  name: string,
  initial: Snapshot,
  tick: () => number,
  direction?: Direction,
) {
  const state: Snapshot = { ...initial };
  const deps: SettingsSyncDeps = {
    token: "token",
    drive,
    device: name,
    kind: name === "pc" ? "windows" : "android",
    storage: memoryStorage(),
    now: tick,
    direction,
    settings: {
      snapshot: async () => ({
        snap: { ...state },
        known: () => true,
        library: "lib",
      }),
      apply: async (c) => {
        Object.assign(state, c.set);
        for (const k of c.remove) delete state[k];
      },
    },
  };
  return { state, deps, sync: () => syncSettings(deps) };
}

function pair() {
  const drive = fakeDrive();
  let clock = 1000;
  const tick = () => ++clock;
  const pc = device(
    drive,
    "pc",
    { look: "dark", "group.fiction": { name: "Fiction", position: null } },
    tick,
  );
  const phone = device(drive, "phone", { look: "light" }, tick);
  return { drive, pc, phone };
}

describe("a direction change and deleted groups", () => {
  async function two() {
    const { pc, phone } = pair();
    await pc.sync();
    await phone.sync();
    const groups = () => [pc, phone].map((d) => "group.fiction" in d.state);
    return { pc, phone, groups };
  }

  it("brings back a group deleted while this device only got", async () => {
    const { pc, phone, groups } = await two();
    phone.deps.direction = "receive";
    await phone.sync();
    delete phone.state["group.fiction"];
    phone.state.look = "sepia";
    await phone.sync();
    phone.deps.direction = "both";
    await phone.sync();
    await pc.sync();
    expect(groups()).toEqual([true, true]);
    // A changed setting is no delete: it goes out.
    expect(pc.state.look).toBe("sepia");
    delete phone.state["group.fiction"];
    await phone.sync();
    await pc.sync();
    expect(groups()).toEqual([false, false]);
  });

  it("keeps a group others deleted while this device only sent", async () => {
    const { pc, phone, groups } = await two();
    phone.deps.direction = "send";
    await phone.sync();
    delete pc.state["group.fiction"];
    await pc.sync();
    await phone.sync();
    phone.deps.direction = "both";
    await phone.sync();
    await pc.sync();
    expect(groups()).toEqual([true, true]);
  });

  it("does not bring back a group whose delete was sent before", async () => {
    const { phone } = await two();
    delete phone.state["group.fiction"];
    await phone.sync();
    phone.deps.direction = "receive";
    await phone.sync();
    phone.deps.direction = "both";
    await phone.sync();
    expect("group.fiction" in phone.state).toBe(false);
  });
});

describe("syncSettings", () => {
  it("a new device takes the other's settings, not its own defaults", async () => {
    const { pc, phone } = pair();
    await pc.sync();
    const changed = await phone.sync();
    expect(phone.state).toEqual(pc.state);
    expect(changed.sort()).toEqual(["group.fiction", "look"]);
  });

  it("a change and a delete on one device reach the other", async () => {
    const { pc, phone } = pair();
    await pc.sync();
    await phone.sync();
    phone.state.look = "light";
    delete phone.state["group.fiction"];
    await phone.sync();
    await pc.sync();
    expect(pc.state).toEqual({ look: "light" });
  });

  it("changes made on both devices both survive", async () => {
    const { pc, phone } = pair();
    await pc.sync();
    await phone.sync();
    pc.state["reader.font"] = "sans";
    phone.state.look = "light";
    await pc.sync();
    await phone.sync();
    await pc.sync();
    expect(pc.state).toEqual(phone.state);
    expect(pc.state).toMatchObject({ look: "light", "reader.font": "sans" });
  });

  it("writes settings- files and pushes only on change", async () => {
    const { drive, pc } = pair();
    await pc.sync();
    await pc.sync();
    expect(Object.values(drive.files).map((f) => f.name)).toEqual([
      "settings-pc.json",
    ]);
    expect(drive.create).toHaveBeenCalledTimes(1);
    expect(drive.update).not.toHaveBeenCalled();
  });

  it("downloads another device's file again only after it changed", async () => {
    const { drive, pc, phone } = pair();
    await phone.sync();
    await pc.sync();
    await pc.sync();
    expect(drive.download).toHaveBeenCalledTimes(1);
  });
});

describe("syncSettings, one direction", () => {
  it("send only: its settings go out, the others' do not come in", async () => {
    const drive = fakeDrive();
    let clock = 1000;
    const tick = () => ++clock;
    const pc = device(drive, "pc", { look: "dark" }, tick);
    const phone = device(drive, "phone", { look: "light" }, tick, "send");
    await pc.sync();
    await phone.sync();
    expect(phone.state.look).toBe("light");
    await pc.sync();
    expect(pc.state.look).toBe("light");
  });

  it("receive only: takes the others' settings, writes no file", async () => {
    const drive = fakeDrive();
    let clock = 1000;
    const tick = () => ++clock;
    const pc = device(drive, "pc", { look: "dark" }, tick);
    const phone = device(drive, "phone", { look: "light" }, tick, "receive");
    await pc.sync();
    await phone.sync();
    expect(phone.state.look).toBe("dark");
    phone.state["reader.font"] = "sans";
    await phone.sync();
    expect(Object.values(drive.files).map((f) => f.name)).toEqual([
      "settings-pc.json",
    ]);
  });
});
