import { describe, expect, it } from "vitest";
import { startLibrary, type Port } from "./client";
import type { Question, Reply } from "./worker";

/** A worker that answers when the test says so. */
function fakeWorker() {
  const asked: Question[] = [];
  const port = {
    asked,
    stopped: false,
    onmessage: null,
    onerror: null,
    postMessage: (q: Question) => void asked.push(q),
    terminate: () => void (port.stopped = true),
    say: (reply: Reply) =>
      port.onmessage?.({ data: reply } as MessageEvent<Reply>),
  } as Port & {
    asked: Question[];
    stopped: boolean;
    say(reply: Reply): void;
  };
  return port;
}

async function open(ready: "browser" | "memory" = "browser") {
  const worker = fakeWorker();
  const starting = startLibrary(() => worker);
  worker.say({ ready });
  return { worker, client: await starting };
}

describe("startLibrary", () => {
  it("says whether the browser keeps the books", async () => {
    expect((await open("browser")).client.kept).toBe("browser");
    expect((await open("memory")).client.kept).toBe("memory");
  });

  it("gives each question its own answer", async () => {
    const { worker, client } = await open();
    const a = client.call("a");
    const b = client.call("b", { hash: "x" });
    expect(worker.asked[1]).toMatchObject({
      command: "b",
      args: { hash: "x" },
    });
    worker.say({ id: worker.asked[1].id, value: 2 });
    worker.say({ id: worker.asked[0].id, error: "unknown book" });
    expect(await b).toBe(2);
    await expect(a).rejects.toThrow("unknown book");
  });

  it("says why the library did not open", async () => {
    const worker = fakeWorker();
    const starting = startLibrary(() => worker);
    worker.say({ failed: "the database is damaged" });
    await expect(starting).rejects.toThrow("the database is damaged");
    // Left running, it could keep the library from every other tab.
    expect(worker.stopped).toBe(true);
  });

  it("waits for a save before it closes", async () => {
    const { worker, client } = await open();
    const saved = client.call("save_position");
    const closing = client.close();
    await expect(client.call("library_books")).rejects.toThrow("another tab");
    worker.say({ id: worker.asked[0].id, value: null });
    await saved;
    expect(worker.stopped).toBe(false);
    worker.say({ id: worker.asked[1].id, value: [] });
    await closing;
    expect(worker.stopped).toBe(true);
  });

  it("leaves no question waiting when the worker crashes", async () => {
    const { worker, client } = await open();
    const asked = client.call("library_books");
    worker.onerror?.({ message: "out of memory" } as ErrorEvent);
    await expect(asked).rejects.toThrow("out of memory");
  });
});
