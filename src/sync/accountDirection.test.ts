import { describe, expect, it, vi } from "vitest";
import { openAccount, saveMainDevice } from "./accountDirection";
import type { DriveFile } from "./drive";

function memoryDrive() {
  const files = new Map<string, DriveFile & { body: string }>();
  let tick = 0;
  const drive = {
    listAll: async () => [...files.values()],
    download: async (_token: string, id: string) => files.get(id)!.body,
    create: vi.fn(async (_token: string, name: string, body: string) => {
      const id = String(++tick);
      files.set(id, {
        id,
        name,
        body,
        modifiedTime: new Date(tick).toISOString(),
      });
      return id;
    }),
    update: vi.fn(async (_token: string, id: string, body: string) => {
      files.set(id, {
        ...files.get(id)!,
        body,
        modifiedTime: new Date(++tick).toISOString(),
      });
    }),
  };
  return drive;
}

describe("account direction", () => {
  it("defaults to both ways without writing a setting", async () => {
    const drive = memoryDrive();
    expect((await openAccount("token", "pc", drive)).direction).toBe("both");
    expect(drive.create).not.toHaveBeenCalled();
  });

  it("lets a receiver change the rule for everyone", async () => {
    const drive = memoryDrive();
    const pc = () => openAccount("token", "pc", drive);
    const phone = () => openAccount("token", "phone", drive);
    await saveMainDevice("token", "phone", drive);
    expect((await pc()).direction).toBe("receive");
    expect((await phone()).direction).toBe("send");
    await saveMainDevice("token", "pc", drive);
    expect((await phone()).direction).toBe("receive");
    expect((await pc()).direction).toBe("send");
    await saveMainDevice("token", null, drive);
    expect((await pc()).direction).toBe("both");
    expect((await phone()).direction).toBe("both");
    expect(drive.create).toHaveBeenCalledTimes(1);
  });

  it("ignores old files from other receivers in every engine", async () => {
    const drive = memoryDrive();
    for (const kind of ["settings", "places", "library", "positions"]) {
      for (const id of ["pc", "phone", "tablet"])
        await drive.create("token", kind + "-" + id + ".json", "{}");
    }
    await saveMainDevice("token", "phone", drive);
    const pc = await openAccount("token", "pc", drive);
    for (const prefix of ["settings-", "places-", "library-", "positions-"]) {
      const files = await pc.drive.listFiles("token", prefix);
      expect(files.map((f) => f.name)).toEqual([prefix + "phone.json"]);
    }
  });

  it("breaks a simultaneous first write by Drive time and fails closed on bad data", async () => {
    const drive = memoryDrive();
    await Promise.all([
      saveMainDevice("token", "pc", drive),
      saveMainDevice("token", "phone", drive),
    ]);
    expect((await openAccount("token", "phone", drive)).direction).toBe("send");
    await drive.update("token", "2", "{}");
    await expect(openAccount("token", "pc", drive)).rejects.toThrow();
  });
});
