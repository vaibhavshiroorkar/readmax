import { expect, it, vi } from "vitest";
import type { LibraryClient } from "./client";
import { Session, type Stage } from "./session";

vi.mock("@tauri-apps/plugin-log", () => ({ error: () => Promise.resolve() }));

let test = 0;

function client(over: Partial<LibraryClient> = {}): LibraryClient {
  return {
    kept: "browser",
    call: <T>() => Promise.resolve([] as T),
    close: () => Promise.resolve(),
    ...over,
  };
}

/** A tab of this test's own library. */
function tab(open = () => Promise.resolve(client()), moveIn = noOldBooks) {
  const session = new Session({ open, moveIn, name: `session-${test}` });
  const seen: Stage["kind"][] = [];
  session.subscribe(() => seen.push(session.stage.kind));
  return { session, seen };
}
const noOldBooks = (): Promise<string | null> => Promise.resolve(null);

it("opens the library, with the books kept before", async () => {
  test += 1;
  const moveIn = vi.fn(() => Promise.resolve("One book stays behind."));
  const { session } = tab(undefined, moveIn);
  await session.begin();
  expect(session.stage).toEqual({
    kind: "ready",
    kept: "browser",
    notice: "One book stays behind.",
  });
  expect(moveIn).toHaveBeenCalledOnce();
});

it("begins once, however often it is asked", async () => {
  test += 1;
  const open = vi.fn(() => Promise.resolve(client()));
  const { session } = tab(open);
  await Promise.all([session.begin(), session.begin()]);
  expect(open).toHaveBeenCalledOnce();
});

it("takes the library from another tab, which saves first", async () => {
  test += 1;
  const log: string[] = [];
  const first = tab(() =>
    Promise.resolve(
      client({ close: () => Promise.resolve(void log.push("first saved")) }),
    ),
  );
  const second = tab(() => {
    log.push("second opened");
    return Promise.resolve(client());
  });
  await first.session.begin();
  await second.session.begin();
  expect(second.session.stage.kind).toBe("elsewhere");
  await second.session.takeOver();
  expect(log).toEqual(["first saved", "second opened"]);
  expect(first.session.stage.kind).toBe("elsewhere");
  expect(second.session.stage.kind).toBe("ready");
  await expect(first.session.call("library_books")).rejects.toThrow("tab");
});

it("says why the library did not open", async () => {
  test += 1;
  const { session } = tab(() => Promise.reject(new Error("damaged")));
  await session.begin();
  expect(session.stage).toEqual({ kind: "failed", message: "damaged" });
});

it("finishes opening before it lets go, so the library is closed", async () => {
  test += 1;
  const log: string[] = [];
  let opened = () => {};
  const first = tab(async () => {
    await new Promise<void>((done) => (opened = done));
    log.push("first opened");
    return client({
      close: () => Promise.resolve(void log.push("first closed")),
    });
  });
  const second = tab(() => {
    log.push("second opened");
    return Promise.resolve(client());
  });
  const beginning = first.session.begin();
  await second.session.begin();
  const taking = second.session.takeOver();
  await new Promise((done) => setTimeout(done, 50));
  opened();
  await Promise.all([beginning, taking]);
  expect(log).toEqual(["first opened", "first closed", "second opened"]);
  expect(first.session.stage.kind).toBe("elsewhere");
});

it("tells the move whether this window keeps anything", async () => {
  test += 1;
  const moveIn = vi.fn(() => Promise.resolve(null));
  const { session } = tab(
    () => Promise.resolve(client({ kept: "memory" })),
    moveIn,
  );
  await session.begin();
  expect(moveIn).toHaveBeenCalledWith(expect.anything(), "memory");
});
