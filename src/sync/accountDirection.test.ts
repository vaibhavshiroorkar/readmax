import { describe, expect, it, vi } from "vitest";
import {
  forgetDirection,
  openAccount,
  saveDirection,
} from "./accountDirection";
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
  return { ...drive, files };
}

/** What an older Readmax makes of the file: parseMain in 0.5.3. */
function oldVersion(text: string): string | null {
  const data = JSON.parse(text) as { version?: unknown; main?: unknown };
  if (
    data.version === 1 &&
    (data.main === null || typeof data.main === "string")
  )
    return data.main as string | null;
  throw new Error("Update Readmax before syncing.");
}

describe("direction per device", () => {
  type Drive = ReturnType<typeof memoryDrive>;
  const open = (drive: Drive, id: string) => openAccount("token", id, drive);
  const directions = async (drive: Drive, ...ids: string[]) =>
    Object.fromEntries(
      await Promise.all(
        ids.map(async (id) => [id, (await open(drive, id)).direction]),
      ),
    ) as Record<string, string>;
  const rule = (drive: Drive) =>
    [...drive.files.values()].find((f) => f.name === "direction.json")!;
  const seed = async (drive: Drive, ...ids: string[]) => {
    for (const id of ids)
      await drive.create("token", `library-${id}.json`, "{}");
  };

  it("starts every device both ways, writing nothing", async () => {
    const drive = memoryDrive();
    expect((await open(drive, "pc")).direction).toBe("both");
    expect(drive.create).not.toHaveBeenCalled();
  });

  it("lets any device set any other, one file for all", async () => {
    const drive = memoryDrive();
    await seed(drive, "pc", "phone", "tablet");
    await saveDirection("token", "phone", "receive", drive);
    await saveDirection("token", "tablet", "send", drive);
    expect(await directions(drive, "pc", "phone", "tablet")).toEqual({
      pc: "both",
      phone: "receive",
      tablet: "send",
    });
    await saveDirection("token", "phone", "both", drive);
    expect((await open(drive, "phone")).direction).toBe("both");
    expect((await open(drive, "newcomer")).direction).toBe("both");
  });

  it("carries the main device over: it sends, the others get", async () => {
    const drive = memoryDrive();
    await seed(drive, "pc", "phone", "tablet");
    await drive.create(
      "token",
      "direction.json",
      JSON.stringify({ version: 1, main: "pc" }),
    );
    expect(await directions(drive, "pc", "phone", "tablet")).toEqual({
      pc: "send",
      phone: "receive",
      tablet: "receive",
    });
    // Carried over once: a device that joins later starts both ways.
    expect((await open(drive, "newcomer")).direction).toBe("both");
    expect(oldVersion(rule(drive).body)).toBe("pc");
    await saveDirection("token", "phone", "both", drive);
    expect(await directions(drive, "pc", "phone", "tablet")).toEqual({
      pc: "send",
      phone: "both",
      tablet: "receive",
    });
  });

  it("carries both ways over without a write", async () => {
    const drive = memoryDrive();
    await drive.create("token", "direction.json", '{"version":1,"main":null}');
    expect((await open(drive, "pc")).direction).toBe("both");
    expect(drive.update).not.toHaveBeenCalled();
  });

  it("lets an older version sync only when it would do the same", async () => {
    const drive = memoryDrive();
    await seed(drive, "pc", "phone", "tablet");
    await saveDirection("token", "phone", "receive", drive);
    // An old phone would take "no main device" as both ways, and send.
    expect(() => oldVersion(rule(drive).body)).toThrow();
    await saveDirection("token", "tablet", "receive", drive);
    expect(() => oldVersion(rule(drive).body)).toThrow();
    await saveDirection("token", "pc", "send", drive);
    expect(oldVersion(rule(drive).body)).toBe("pc");
    for (const id of ["pc", "phone", "tablet"])
      await saveDirection("token", id, "both", drive);
    expect(oldVersion(rule(drive).body)).toBeNull();
  });

  it("follows an older version that chose a main device", async () => {
    const drive = memoryDrive();
    await seed(drive, "pc", "phone");
    await saveDirection("token", "pc", "receive", drive);
    await drive.update("token", rule(drive).id, '{"version":1,"main":"pc"}');
    expect(await directions(drive, "pc", "phone")).toEqual({
      pc: "send",
      phone: "receive",
    });
  });

  it("leaves out the files of a device that only gets, in every engine", async () => {
    const drive = memoryDrive();
    const kinds = ["settings-", "places-", "library-", "positions-"];
    for (const kind of kinds)
      for (const id of ["pc", "phone", "tablet"])
        await drive.create("token", `${kind}${id}.json`, "{}");
    await saveDirection("token", "tablet", "receive", drive);
    const pc = await open(drive, "pc");
    for (const kind of kinds)
      expect(
        (await pc.drive.listFiles("token", kind)).map((f) => f.name),
      ).toEqual([`${kind}pc.json`, `${kind}phone.json`]);
  });

  it("forgets a removed device, which comes back both ways", async () => {
    const drive = memoryDrive();
    await seed(drive, "pc", "phone");
    await saveDirection("token", "phone", "receive", drive);
    await forgetDirection("token", "phone", drive);
    expect(rule(drive).body).not.toContain("phone");
    expect((await open(drive, "phone")).direction).toBe("both");
  });

  it("stops on a rule it cannot read, and never overwrites it", async () => {
    for (const body of [
      "{}",
      '{"version":3}',
      '{"version":2,"devices":{"pc":"sideways"}}',
    ]) {
      const drive = memoryDrive();
      await drive.create("token", "direction.json", body);
      await expect(open(drive, "pc")).rejects.toThrow("Update Readmax");
      await expect(saveDirection("token", "pc", "send", drive)).rejects.toThrow(
        "Update Readmax",
      );
      expect(rule(drive).body).toBe(body);
    }
  });
});
