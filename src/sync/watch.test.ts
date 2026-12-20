import { describe, expect, it, vi } from "vitest";
import type { DriveFile } from "./drive";
import { autoSync, markSeen, remoteChange, type AutoSyncDeps } from "./watch";

/** One app-data folder shared by two fake devices. */
function fakeDrive() {
  let clock = 0;
  const files = new Map<string, string>();
  return {
    write: (name: string) => void files.set(name, `t${++clock}`),
    listAll: vi.fn(async (): Promise<DriveFile[]> =>
      [...files].map(([name, modifiedTime]) => ({
        id: name,
        name,
        modifiedTime,
      })),
    ),
  };
}

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
}

function watcher(drive: ReturnType<typeof fakeDrive>, device: string) {
  return {
    token: async () => "token",
    listAll: drive.listAll,
    device,
    storage: memoryStorage(),
  };
}

describe("remoteChange", () => {
  it("sees another device's write, and only once", async () => {
    const drive = fakeDrive();
    const phone = watcher(drive, "phone");
    drive.write("positions-pc.json");

    const first = await remoteChange(phone);
    expect(first).not.toBeNull();
    markSeen(phone.storage, first!);
    expect(await remoteChange(phone)).toBeNull();

    drive.write("positions-pc.json");
    expect(await remoteChange(phone)).not.toBeNull();
  });

  it("ignores this device's own files", async () => {
    const drive = fakeDrive();
    const phone = watcher(drive, "phone");
    markSeen(phone.storage, (await remoteChange(phone))!);
    drive.write("positions-phone.json");
    drive.write("settings-phone.json");
    drive.write("library-phone.json");
    expect(await remoteChange(phone)).toBeNull();
  });

  it("sees a new device and every kind of file", async () => {
    const drive = fakeDrive();
    const phone = watcher(drive, "phone");
    markSeen(phone.storage, (await remoteChange(phone))!);
    for (const name of [
      "direction.json",
      "places-pc.json",
      "settings-pc.json",
      "library-pc.json",
      "positions-tablet.json",
    ]) {
      drive.write(name);
      const mark = await remoteChange(phone);
      expect(mark, name).not.toBeNull();
      markSeen(phone.storage, mark!);
    }
  });

  it("does nothing when signed out", async () => {
    const drive = fakeDrive();
    const phone = { ...watcher(drive, "phone"), token: async () => null };
    expect(await remoteChange(phone)).toBeNull();
    expect(drive.listAll).not.toHaveBeenCalled();
  });
});

function autoDeps(drive: ReturnType<typeof fakeDrive>, device: string) {
  const calls: string[] = [];
  const deps: AutoSyncDeps & { calls: string[] } = {
    ...watcher(drive, device),
    calls,
    enabled: () => true,
    sync: async () => void calls.push("sync"),
    failed: () => false,
  };
  return deps;
}

describe("autoSync", () => {
  it("runs a full sync only when another device wrote", async () => {
    const drive = fakeDrive();
    const phone = autoDeps(drive, "phone");
    await autoSync(phone, false);
    expect(phone.calls).toEqual(["sync"]);
    await autoSync(phone, false);
    await autoSync(phone, false);
    expect(phone.calls).toEqual(["sync"]);
    expect(drive.listAll).toHaveBeenCalledTimes(3);

    drive.write("places-pc.json");
    await autoSync(phone, false);
    expect(phone.calls).toEqual(["sync", "sync"]);
  });

  it("a forced run syncs with nothing new", async () => {
    const drive = fakeDrive();
    const phone = autoDeps(drive, "phone");
    await autoSync(phone, true);
    await autoSync(phone, true);
    expect(phone.calls).toEqual(["sync", "sync"]);
  });

  it("checks again after a failed sync", async () => {
    const drive = fakeDrive();
    const phone = { ...autoDeps(drive, "phone"), failed: () => true };
    drive.write("positions-pc.json");
    await autoSync(phone, false);
    await autoSync(phone, false);
    expect(phone.calls).toEqual(["sync", "sync"]);
  });

  it("a forced run still syncs when the check fails, so the error shows", async () => {
    const drive = fakeDrive();
    drive.listAll.mockRejectedValueOnce(new TypeError("offline"));
    const phone = autoDeps(drive, "phone");
    await autoSync(phone, true);
    expect(phone.calls).toEqual(["sync"]);
  });

  it("a check that fails stays quiet and starts no sync", async () => {
    const drive = fakeDrive();
    drive.listAll.mockRejectedValueOnce(new TypeError("offline"));
    const phone = autoDeps(drive, "phone");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await autoSync(phone, false);
    expect(phone.calls).toEqual([]);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("does nothing with sync off", async () => {
    const drive = fakeDrive();
    const phone = { ...autoDeps(drive, "phone"), enabled: () => false };
    await autoSync(phone, true);
    expect(phone.calls).toEqual([]);
    expect(drive.listAll).not.toHaveBeenCalled();
  });

  it("two devices: a change on one reaches the other at its next check", async () => {
    const drive = fakeDrive();
    const pc = autoDeps(drive, "pc");
    const phone = autoDeps(drive, "phone");
    // A full sync writes this device's file only when it has news, as the
    // engines do (they compare a digest): here, on the first run.
    for (const [deps, name] of [
      [pc, "settings-pc.json"],
      [phone, "settings-phone.json"],
    ] as const) {
      deps.sync = async () => {
        if (!deps.calls.length) drive.write(name);
        deps.calls.push("sync");
      };
    }
    await autoSync(pc, true);
    await autoSync(phone, true);
    await autoSync(pc, false); // sees the phone's first file
    await autoSync(phone, false);
    await autoSync(pc, false);
    await autoSync(phone, false);
    // Quiet now: each check is one list and no sync.
    expect(pc.calls.length).toBe(2);
    expect(phone.calls.length).toBe(1);

    drive.write("settings-pc.json"); // a setting changed on the PC
    await autoSync(phone, false);
    expect(phone.calls.length).toBe(2);
  });
});
