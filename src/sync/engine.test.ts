import { describe, expect, it, vi } from "vitest";
import { buildDeviceFile, type OwnPosition } from "./deviceFile";
import type { DriveFile } from "./drive";
import { deviceKinds, syncOnce, type SyncDeps } from "./engine";

function at(hash: string, fraction: number, updatedAt: number): OwnPosition {
  return {
    hash,
    locator: { kind: "page", index: 1, total: 100, fraction },
    updatedAt,
  };
}

/** A Drive app-data folder in memory. */
function fakeDrive(files: Record<string, { name: string; body: string }>) {
  let clock = 0;
  const times: Record<string, string> = {};
  const touch = (id: string) => (times[id] = `t${++clock}`);
  Object.keys(files).forEach(touch);
  return {
    files,
    listFiles: vi.fn(async (): Promise<DriveFile[]> =>
      Object.entries(files).map(([id, f]) => ({
        id,
        name: f.name,
        modifiedTime: times[id],
      })),
    ),
    download: vi.fn(async (_t: string, id: string) => files[id].body),
    create: vi.fn(async (_t: string, name: string, body: string) => {
      const id = `id-${name}`;
      files[id] = { name, body };
      touch(id);
      return id;
    }),
    update: vi.fn(async (_t: string, id: string, body: string) => {
      files[id].body = body;
      touch(id);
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

function deps(
  drive: ReturnType<typeof fakeDrive>,
  own: OwnPosition[],
  overrides: Partial<SyncDeps> = {},
): SyncDeps {
  return {
    token: async () => "token",
    drive,
    ownPositions: async () => own,
    apply: async (positions) => positions.map((p) => p.hash),
    device: "pc",
    kind: "windows",
    storage: memoryStorage(),
    ...overrides,
  };
}

const phoneFile = (positions: OwnPosition[]) => ({
  name: "positions-phone.json",
  body: buildDeviceFile("phone", "android", positions),
});

describe("syncOnce", () => {
  it("does nothing when signed out", async () => {
    const drive = fakeDrive({});
    const result = await syncOnce(deps(drive, [], { token: async () => null }));
    expect(result).toEqual({ kind: "signedOut" });
    expect(drive.listFiles).not.toHaveBeenCalled();
  });

  it("applies the other device's places and names its kind", async () => {
    const drive = fakeDrive({ p: phoneFile([at("a", 0.6, 50)]) });
    const apply = vi.fn(async () => ["a"]);
    const d = deps(drive, [], { apply });
    const result = await syncOnce(d);
    expect(apply).toHaveBeenCalledWith([
      { ...at("a", 0.6, 50), device: "phone" },
    ]);
    expect(result).toEqual({ kind: "done", moved: ["a"] });
    expect(deviceKinds(d.storage)).toEqual({ phone: "android" });
  });

  it("creates this device's file once, then updates it only on change", async () => {
    const drive = fakeDrive({});
    const d = deps(drive, [at("a", 0.1, 1)]);
    await syncOnce(d);
    expect(drive.create).toHaveBeenCalledTimes(1);
    await syncOnce(d);
    expect(drive.update).not.toHaveBeenCalled();
    await syncOnce({ ...d, ownPositions: async () => [at("a", 0.2, 2)] });
    expect(drive.update).toHaveBeenCalledTimes(1);
    expect(drive.files["id-positions-pc.json"].body).toContain(
      '"fraction":0.2',
    );
  });

  it("creates no file for a device with nothing read yet", async () => {
    const drive = fakeDrive({});
    await syncOnce(deps(drive, []));
    expect(drive.create).not.toHaveBeenCalled();
  });

  it("downloads a file again only after it changed", async () => {
    const drive = fakeDrive({ p: phoneFile([at("a", 0.6, 50)]) });
    const d = deps(drive, []);
    await syncOnce(d);
    await syncOnce(d);
    expect(drive.download).toHaveBeenCalledTimes(1);
    await drive.update("token", "p", phoneFile([at("a", 0.7, 60)]).body);
    await syncOnce(d);
    expect(drive.download).toHaveBeenCalledTimes(2);
  });

  it("keeps syncing when one file cannot be read", async () => {
    const drive = fakeDrive({
      bad: { name: "positions-new.json", body: '{"version":9}' },
      p: phoneFile([at("a", 0.6, 50)]),
    });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const apply = vi.fn(async () => []);
    await syncOnce(deps(drive, [], { apply }));
    expect(apply).toHaveBeenCalledWith([
      { ...at("a", 0.6, 50), device: "phone" },
    ]);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("never reads its own file back as another device's", async () => {
    const drive = fakeDrive({
      mine: {
        name: "positions-pc.json",
        body: buildDeviceFile("pc", "windows", [at("a", 0.9, 99)]),
      },
    });
    const apply = vi.fn(async () => []);
    await syncOnce(deps(drive, [], { apply }));
    expect(apply).toHaveBeenCalledWith([]);
    expect(drive.download).not.toHaveBeenCalled();
  });
});

describe("syncOnce, one direction", () => {
  it("send only: moves nothing here, still writes its file", async () => {
    const drive = fakeDrive({ p: phoneFile([at("a", 0.6, 50)]) });
    const apply = vi.fn(async () => ["a"]);
    const result = await syncOnce(
      deps(drive, [at("b", 0.2, 3)], { apply, direction: "send" }),
    );
    expect(apply).not.toHaveBeenCalled();
    expect(drive.download).not.toHaveBeenCalled();
    expect(result).toEqual({ kind: "done", moved: [] });
    expect(drive.create).toHaveBeenCalledTimes(1);
  });

  it("receive only: moves places here, writes nothing", async () => {
    const drive = fakeDrive({ p: phoneFile([at("a", 0.6, 50)]) });
    const result = await syncOnce(
      deps(drive, [at("b", 0.2, 3)], { direction: "receive" }),
    );
    expect(result).toEqual({ kind: "done", moved: ["a"] });
    expect(drive.create).not.toHaveBeenCalled();
    expect(drive.update).not.toHaveBeenCalled();
  });
});
