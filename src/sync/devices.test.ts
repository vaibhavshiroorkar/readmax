// The user (2026-12-21): "I see too many devices in sync and cannot identify
// them". Every device, test builds included, left files in Drive under a
// random id, and the list showed only "Android 3fa2".
import { describe, expect, it, vi } from "vitest";
import type { DriveFile } from "./drive";
import {
  androidModel,
  buildMeta,
  deviceRows,
  OLD_AFTER_MS,
  publishSelf,
  readDeviceInfo,
  readDevices,
  removeDevice,
  renameDevice,
} from "./devices";

const NOW = Date.parse("2026-12-21T12:00:00Z");
const DAY = 86_400_000;

function memoryDrive() {
  const files = new Map<string, DriveFile & { body: string }>();
  let tick = 0;
  const put = (name: string, body: string, ago = 0) => {
    const id = `f${++tick}`;
    files.set(id, {
      id,
      name,
      body,
      modifiedTime: new Date(NOW - ago).toISOString(),
    });
    return id;
  };
  const drive = {
    files,
    put,
    names: () => [...files.values()].map((f) => f.name).sort(),
    listAll: async () => [...files.values()],
    download: async (_token: string, id: string) => files.get(id)!.body,
    create: vi.fn(async (_token: string, name: string, body: string) =>
      put(name, body),
    ),
    update: vi.fn(async (_token: string, id: string, body: string) => {
      files.set(id, { ...files.get(id)!, body });
    }),
    remove: vi.fn(async (_token: string, id: string) => {
      files.delete(id);
    }),
  };
  return drive;
}

const meta = (name: string | null, kind: "android" | "windows", test = false) =>
  buildMeta({ name, kind, test });

describe("device names", () => {
  it("names each device by model or PC name, kind and test build", async () => {
    const drive = memoryDrive();
    drive.put("positions-pc.json", "{}");
    drive.put("positions-phone.json", "{}", 2 * DAY);
    drive.put("device-phone.json", meta("Pixel 7", "android"), 2 * DAY);
    drive.put("positions-emu.json", "{}", DAY);
    drive.put(
      "device-emu.json",
      meta("sdk_gphone64_x86_64", "android", true),
      DAY,
    );
    drive.put("places-ab12cd34.json", "{}", 3 * DAY);
    const { rows } = await readDevices("t", "pc", NOW, () => null, drive);
    expect(rows.map((r) => [r.id, r.label, r.self])).toEqual([
      ["pc", "This device", true],
      ["emu", "sdk_gphone64_x86_64, Android, test build", false],
      ["phone", "Pixel 7, Android", false],
      ["ab12cd34", "Unknown device ab12", false],
    ]);
  });

  it("names this device by its own meta once it published one", async () => {
    const drive = memoryDrive();
    drive.put("device-pc.json", meta("READING-PC", "windows"));
    const { rows } = await readDevices("t", "pc", NOW, () => null, drive);
    expect(rows[0].label).toBe("READING-PC, Windows");
  });

  it("falls back to the kind sync saw when a device has no meta", () => {
    const files = [
      { id: "1", name: "positions-3fa2aa.json", modifiedTime: "2026-12-20" },
    ];
    const rows = deviceRows(files, {}, {}, "pc", NOW, () => "android");
    expect(rows.find((r) => r.id === "3fa2aa")?.label).toBe(
      "Android device 3fa2",
    );
  });

  it("shows a name the user gave instead of the device's own", async () => {
    const drive = memoryDrive();
    drive.put("positions-phone.json", "{}");
    drive.put("device-phone.json", meta("SM-S918B", "android"));
    await renameDevice("t", "phone", "Work phone", drive);
    const { rows } = await readDevices("t", "pc", NOW, () => null, drive);
    expect(rows.find((r) => r.id === "phone")?.label).toBe("Work phone");
    await renameDevice("t", "phone", "  ", drive);
    const again = await readDevices("t", "pc", NOW, () => null, drive);
    expect(again.rows.find((r) => r.id === "phone")?.label).toBe(
      "SM-S918B, Android",
    );
  });
});

describe("old devices", () => {
  it("marks devices not seen for 30 days as old, never this one", () => {
    const at = (ago: number) => new Date(NOW - ago).toISOString();
    const files = [
      { id: "1", name: "positions-recent.json", modifiedTime: at(DAY) },
      {
        id: "2",
        name: "positions-gone.json",
        modifiedTime: at(OLD_AFTER_MS + DAY),
      },
      // A device's newest file counts.
      { id: "3", name: "settings-gone2.json", modifiedTime: at(40 * DAY) },
      { id: "4", name: "places-gone2.json", modifiedTime: at(2 * DAY) },
      { id: "5", name: "positions-pc.json", modifiedTime: at(90 * DAY) },
    ];
    const rows = deviceRows(files, {}, {}, "pc", NOW, () => null);
    const old = Object.fromEntries(rows.map((r) => [r.id, r.old]));
    expect(old).toEqual({ pc: false, recent: false, gone: true, gone2: false });
  });
});

describe("removing a device", () => {
  it("deletes that device's files and its name, nothing else", async () => {
    const drive = memoryDrive();
    for (const p of ["library", "positions", "places", "settings", "device"])
      drive.put(`${p}-old.json`, "{}");
    drive.put("positions-pc.json", "{}");
    drive.put("positions-older.json", "{}");
    drive.put("direction.json", JSON.stringify({ version: 1, main: null }));
    await renameDevice("t", "old", "Old laptop", drive);
    await removeDevice("t", "old", "pc", null, drive);
    expect(drive.names()).toEqual([
      "direction.json",
      "names.json",
      "positions-older.json",
      "positions-pc.json",
    ]);
    const { rows } = await readDevices("t", "pc", NOW, () => null, drive);
    expect(rows.map((r) => r.id)).toEqual(["pc", "older"]);
  });

  it("refuses this device and the main device", async () => {
    const drive = memoryDrive();
    drive.put("positions-pc.json", "{}");
    drive.put("positions-main.json", "{}");
    await expect(removeDevice("t", "pc", "pc", null, drive)).rejects.toThrow(
      /this device/i,
    );
    await expect(
      removeDevice("t", "main", "pc", "main", drive),
    ).rejects.toThrow(/main device/i);
    expect(drive.remove).not.toHaveBeenCalled();
  });
});

describe("publishing this device", () => {
  it("writes its meta once, and again only when it changes", async () => {
    const drive = memoryDrive();
    const storage = new Map<string, string>();
    const store = {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => void storage.set(k, v),
    };
    const pc = { name: "READING-PC", kind: "windows" as const, test: false };
    await publishSelf("t", await drive.listAll(), "pc", pc, drive, store);
    await publishSelf("t", await drive.listAll(), "pc", pc, drive, store);
    expect(drive.create).toHaveBeenCalledTimes(1);
    expect(drive.update).not.toHaveBeenCalled();
    const renamed = { ...pc, name: "NEW-PC" };
    await publishSelf("t", await drive.listAll(), "pc", renamed, drive, store);
    expect(drive.update).toHaveBeenCalledTimes(1);
    expect(drive.names()).toEqual(["device-pc.json"]);
  });

  it("writes it again after a week, so an idle device is not taken for gone", async () => {
    const drive = memoryDrive();
    const storage = new Map<string, string>();
    const store = {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => void storage.set(k, v),
    };
    const pc = { name: "PC", kind: "windows" as const, test: false };
    const publish = async (now: number) =>
      publishSelf("t", await drive.listAll(), "pc", pc, drive, store, now);
    await publish(NOW);
    await publish(NOW + 6 * DAY);
    expect(drive.update).not.toHaveBeenCalled();
    await publish(NOW + 8 * DAY);
    expect(drive.update).toHaveBeenCalledTimes(1);
  });

  it("says what holds its uploads, in a file older versions still read", async () => {
    const drive = memoryDrive();
    const uploads = { hold: "wifi" as const, background: true };
    const phone = { name: "Pixel 8", kind: "android" as const, test: false };
    drive.put("device-new.json", buildMeta({ ...phone, uploads }));
    drive.put("device-old.json", buildMeta(phone));
    drive.put(
      "device-odd.json",
      JSON.stringify({ version: 1, ...phone, uploads: { hold: "later" } }),
    );
    const { metas } = await readDeviceInfo(
      "t",
      await drive.listAll(),
      ["new", "old", "odd"],
      drive,
    );
    expect(metas.new).toEqual({ ...phone, uploads });
    expect(metas.old).toEqual(phone);
    // A reason a newer Readmax added: known to upload, reason unknown.
    expect(metas.odd.uploads).toEqual({ hold: null, background: false });
    // What 0.5.1 checks before it reads name, kind and test.
    expect(JSON.parse(buildMeta({ ...phone, uploads }))).toMatchObject({
      version: 1,
      ...phone,
    });
  });

  it("writes it again when another device removed it", async () => {
    const drive = memoryDrive();
    const storage = new Map<string, string>();
    const store = {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => void storage.set(k, v),
    };
    const pc = { name: "PC", kind: "windows" as const, test: false };
    await publishSelf("t", await drive.listAll(), "pc", pc, drive, store);
    drive.files.clear();
    await publishSelf("t", await drive.listAll(), "pc", pc, drive, store);
    expect(drive.create).toHaveBeenCalledTimes(2);
  });
});

describe("androidModel", () => {
  it("reads the model from a WebView user agent", () => {
    expect(
      androidModel(
        "Mozilla/5.0 (Linux; Android 14; Pixel 7 Build/UQ1A.240205.002; wv) AppleWebKit/537.36",
      ),
    ).toBe("Pixel 7");
    expect(
      androidModel(
        "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36",
      ),
    ).toBe("SM-S918B");
    expect(androidModel("Mozilla/5.0 (Linux; Android 10; K)")).toBeNull();
    expect(
      androidModel("Mozilla/5.0 (Windows NT 10.0; Win64; x64)"),
    ).toBeNull();
  });
});
