// The library as the browser runs it: the compiled Rust code and the service
// around it, with files in memory. Needs src/web/pkg, so it is not part of
// `npm test`: run `npm run test:web`.
import { readFileSync } from "node:fs";
import { initSync, Library } from "readmax-core";
import { beforeAll, describe, expect, it } from "vitest";
import type { BookEntry, PickedBooks, Position } from "../library/books";
import type { Pick } from "./core";
import { memoryFiles, type Files } from "./files";
import { LibraryService } from "./service";

beforeAll(() =>
  initSync({ module: readFileSync("src/web/pkg/readmax_web_bg.wasm") }),
);

const pick: Pick = async (file, name, mtime) => {
  const bytes = new Uint8Array(await file.arrayBuffer());
  return {
    name,
    size: bytes.length,
    mtime,
    read: (start, end) => bytes.slice(start, end),
  };
};

const PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

/** A FictionBook with a cover. `tail` comes after its end, so it changes the
 *  file and not the book. */
const fb2 = (name: string, title: string, tail = "") =>
  new File(
    [
      `<?xml version="1.0"?><FictionBook xmlns:l="http://www.w3.org/1999/xlink"><description><title-info><book-title>${title}</book-title><coverpage><image l:href="#c"/></coverpage></title-info></description><body><p>Text</p></body><binary id="c" content-type="image/png">${PNG}</binary></FictionBook>${tail}`,
    ],
    name,
    { lastModified: 7 },
  );

function setup(files: Files = memoryFiles()) {
  let now = 1000;
  const core = Library.open_in_memory(now);
  const service = new LibraryService(core, files, pick, () => now++);
  const ask = <T>(command: string, args?: Record<string, unknown>) =>
    service.answer(command, args) as Promise<T>;
  return {
    files,
    service,
    ask,
    add: (...picked: File[]) =>
      ask<PickedBooks>("add_books", { files: picked }),
    books: () => ask<BookEntry[]>("library_books"),
  };
}

describe("adding books", () => {
  it("adds several, and one bad file does not stop the rest", async () => {
    const { add, books } = setup();
    const out = await add(
      fb2("a.fb2", "Emma"),
      new File(["x"], "notes.txt"),
      fb2("b.fb2", "Dune"),
    );
    expect(out.added.map((b) => b.title)).toEqual(["Emma", "Dune"]);
    expect(out.failed).toEqual([expect.stringMatching(/^notes\.txt: .*opens/)]);
    expect(await books()).toHaveLength(2);
  });

  it("knows the same file again, under any name", async () => {
    const { add, books } = setup();
    const [first] = (await add(fb2("a.fb2", "Emma"))).added;
    const out = await add(fb2("copy.fb2", "Emma"));
    expect(out).toEqual({
      added: [],
      already: [{ name: "copy.fb2", path: first.path, hash: first.hash }],
      failed: [],
    });
    expect(await books()).toHaveLength(1);
  });

  it("refuses a different file with the same id, and keeps the first", async () => {
    // The id reads 1 KB at 1, 4 and 16 KB: byte 3000 is in none of them.
    const pad = (c: string) => " ".repeat(2500) + c + " ".repeat(5000);
    const a = fb2("a.fb2", "Emma", pad("a"));
    const { add, ask } = setup();
    const [kept] = (await add(a)).added;
    const out = await add(fb2("b.fb2", "Emma", pad("b")));
    expect(out.already).toEqual([]);
    expect(out.failed).toEqual([expect.stringContaining('"a.fb2"')]);
    expect(await ask("read_book", { hash: kept.hash })).toEqual(
      await a.arrayBuffer(),
    );
  });

  it("keeps two books with one name", async () => {
    const { add } = setup();
    await add(fb2("a.fb2", "Emma"));
    const { added } = await add(fb2("a.fb2", "Dune"));
    expect(added[0].path).toBe("browser:/a (2).fb2");
  });

  it("adds nothing when the disk is full, and says so", async () => {
    const files = memoryFiles();
    files.write = () => Promise.reject(new Error("There is no room"));
    const { add, books } = setup(files);
    const out = await add(fb2("a.fb2", "Emma"));
    expect(out.failed).toEqual(["a.fb2: There is no room"]);
    expect(await books()).toEqual([]);
  });

  it("lets a place be saved between two of many files", async () => {
    const { add, ask } = setup();
    const [{ hash }] = (await add(fb2("a.fb2", "Emma"))).added;
    const done: string[] = [];
    const adding = add(fb2("b.fb2", "Dune"), fb2("c.fb2", "Ulysses")).then(() =>
      done.push("added"),
    );
    const locator = { kind: "cfi", cfi: "/6/2", fraction: 0.5, snippet: null };
    await ask("save_position", { hash, locator }).then(() =>
      done.push("place"),
    );
    await adding;
    expect(done).toEqual(["place", "added"]);
  });

  it("has added a book whose cover found no room", async () => {
    const files = memoryFiles();
    const { write } = files;
    files.write = (folder, name, data) =>
      folder === "books"
        ? write(folder, name, data)
        : Promise.reject(new Error("There is no room"));
    const { add } = setup(files);
    const out = await add(fb2("a.fb2", "Emma"));
    expect(out.failed).toEqual([]);
    expect(out.added).toHaveLength(1);
  });
});

describe("files and books stay together", () => {
  it("drops a file without a book at the next start", async () => {
    const { add, files, service } = setup();
    const [book] = (await add(fb2("a.fb2", "Emma"))).added;
    await files.write("books", "0".repeat(32), new Blob(["half added"]));
    await service.tidy();
    expect(await files.names("books")).toEqual([book.hash]);
  });

  it("does not make a book wait while it looks for lost files", async () => {
    const { add, books, files, service } = setup();
    const { names } = files;
    let listed = () => {};
    files.names = async (folder) => {
      await new Promise<void>((done) => (listed = done));
      return names(folder);
    };
    const tidying = service.tidy();
    const { added } = await add(fb2("a.fb2", "Emma"));
    listed();
    await tidying;
    expect(await books()).toHaveLength(1);
    expect(await names("books")).toEqual([added[0].hash]);
  });

  it("deletes the file and the covers with the book", async () => {
    const { add, ask, files } = setup();
    const [{ hash }] = (await add(fb2("a.fb2", "Emma"))).added;
    expect(await files.names("covers")).toEqual([`${hash}.jpg`]);
    await ask("delete_book", { hash });
    expect(await files.names("books")).toEqual([]);
    expect(await files.names("covers")).toEqual([]);
  });

  it("says that a lost file is missing, and takes it back", async () => {
    const { add, ask, books, files } = setup();
    const file = fb2("a.fb2", "Emma");
    const [{ hash }] = (await add(file)).added;
    await files.remove("books", hash);
    await expect(ask("read_book", { hash })).rejects.toThrow(/missing: a\.fb2/);
    expect((await books())[0].copies).toBe(0);

    const other = [fb2("b.fb2", "Dune")];
    expect(await ask("locate", { hash, files: other })).toBe("different");
    expect(await books()).toHaveLength(1);
    expect(await ask("locate", { hash, files: [file] })).toBe("found");
    expect((await books())[0].copies).toBe(1);
  });
});

describe("reading", () => {
  it("gives the bytes, and notes the time only when asked", async () => {
    const { add, ask, books } = setup();
    const file = fb2("a.fb2", "Emma");
    const [{ hash }] = (await add(file)).added;
    await ask("read_book", { hash, recordOpen: false });
    expect((await books())[0].lastOpened).toBe(0);
    expect(await ask("read_book", { hash })).toEqual(await file.arrayBuffer());
    expect((await books())[0].lastOpened).toBeGreaterThan(0);
  });

  it("keeps the place", async () => {
    const { add, ask, books } = setup();
    const [{ hash }] = (await add(fb2("a.fb2", "Emma"))).added;
    const locator = { kind: "cfi", cfi: "/6/2", fraction: 0.5, snippet: null };
    await ask("save_position", { hash, locator });
    const place = await ask<Position>("get_position", { hash });
    expect(place.locator).toEqual(locator);
    expect((await books())[0].progress).toBe(0.5);
  });
});

describe("covers", () => {
  it("come from the book, and from the page", async () => {
    const { add, ask, files } = setup();
    const [{ hash }] = (await add(fb2("a.fb2", "Emma"))).added;
    const made = await ask<Blob>("cover_file", { path: `covers/${hash}.jpg` });
    expect([...new Uint8Array(await made.arrayBuffer())].slice(0, 2)).toEqual([
      0xff, 0xd8,
    ]);
    const image = Uint8Array.from(atob(PNG), (c) => c.charCodeAt(0));
    const version = await ask<number>("save_cover", {
      hash,
      image,
      custom: true,
    });
    expect(await files.names("custom")).toEqual([`${hash}-${version}.jpg`]);
    await ask("reset_custom_cover", { hash });
    expect(await files.names("custom")).toEqual([]);
    expect(await ask("cover_file", { path: "covers/none.jpg" })).toBeNull();
  });
});
