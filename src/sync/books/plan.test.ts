import { describe, expect, it } from "vitest";
import type { LibraryEntry } from "./libraryFile";
import {
  planBookSync,
  type DriveBook,
  type LocalBook,
  type PlanInput,
} from "./plan";

function book(hash: string, addedAt = 100): LocalBook {
  return {
    hash,
    title: hash.toUpperCase(),
    author: null,
    format: "epub",
    size: 10,
    name: `${hash}.epub`,
    addedAt,
  };
}

function copy(id: string, hash: string, extra: Partial<DriveBook> = {}) {
  return {
    id,
    hash,
    name: `${hash}.epub`,
    size: 10,
    md5: "m",
    trashed: false,
    createdTime: "2026-12-16T00:00:00Z",
    folder: "main",
    ...extra,
  };
}

const present = (hash: string, at: number): LibraryEntry => ({
  hash,
  at,
  deleted: false,
});
const deleted = (hash: string, at: number): LibraryEntry => ({
  hash,
  at,
  deleted: true,
});

function input(patch: Partial<PlanInput>): PlanInput {
  return {
    books: [],
    deleted: [],
    remote: [],
    drive: [],
    seen: {},
    origins: {},
    now: 1000,
    ...patch,
  };
}

describe("planBookSync", () => {
  it("keeps a second Drive copy whose bytes differ", () => {
    const drive = [
      copy("1", "a"),
      copy("2", "a", { createdTime: "2026-12-17T00:00:00Z" }),
      copy("3", "a", { createdTime: "2026-12-18T00:00:00Z", md5: "other" }),
    ];
    const plan = planBookSync(input({ books: [book("a")], drive }));
    expect(plan.trash).toEqual(["2"]);
  });

  it("keeps Drive copies with no checksum to compare", () => {
    const drive = [
      copy("1", "a", { md5: "" }),
      copy("2", "a", { createdTime: "2026-12-17T00:00:00Z", md5: "" }),
    ];
    expect(planBookSync(input({ books: [book("a")], drive })).trash).toEqual(
      [],
    );
  });

  it("uploads a book Drive has no copy of, once", () => {
    const plan = planBookSync(
      input({ books: [book("a"), book("b")], drive: [copy("f1", "b")] }),
    );
    expect(plan.uploads.map((b) => b.hash)).toEqual(["a"]);
    expect(plan.downloads).toEqual([]);
  });

  it("downloads a book another device has, from its Drive copy", () => {
    const plan = planBookSync(
      input({ remote: [[present("a", 50)]], drive: [copy("f1", "a")] }),
    );
    expect(plan.downloads.map((d) => [d.id, d.at])).toEqual([["f1", 50]]);
  });

  it("waits for a book whose copy is not in Drive yet", () => {
    const plan = planBookSync(input({ remote: [[present("a", 50)]] }));
    expect(plan.downloads).toEqual([]);
    expect(plan.waitingForUpload).toEqual(["a"]);
    const ready = planBookSync(
      input({ remote: [[present("a", 50)]], drive: [copy("f1", "a")] }),
    );
    expect(ready.waitingForUpload).toEqual([]);
    expect(ready.downloads).toHaveLength(1);
  });

  it("applies a newer delete from another device and trashes the copy", () => {
    const plan = planBookSync(
      input({
        books: [book("a", 100)],
        remote: [[deleted("a", 200)]],
        drive: [copy("f1", "a")],
      }),
    );
    expect(plan.deletes).toEqual([{ hash: "a", at: 200 }]);
    expect(plan.trash).toEqual(["f1"]);
    expect(plan.own).toEqual([deleted("a", 200)]);
    expect(plan.uploads).toEqual([]);
  });

  it("keeps a book added after the other device deleted it", () => {
    const plan = planBookSync(
      input({
        books: [book("a", 300)],
        remote: [[deleted("a", 200)]],
      }),
    );
    expect(plan.deletes).toEqual([]);
    expect(plan.uploads.map((b) => b.hash)).toEqual(["a"]);
  });

  it("a download in flight does not outrank a delete made meanwhile", () => {
    // Downloaded for the entry at 50, imported at 400; deleted elsewhere at 200.
    const plan = planBookSync(
      input({
        books: [book("a", 400)],
        origins: { a: 50 },
        remote: [[deleted("a", 200)]],
      }),
    );
    expect(plan.deletes).toEqual([{ hash: "a", at: 200 }]);
  });

  it("does not download a book this device deleted later", () => {
    const plan = planBookSync(
      input({
        deleted: [{ hash: "a", deletedAt: 300 }],
        remote: [[present("a", 100)]],
        drive: [copy("f1", "a")],
      }),
    );
    expect(plan.downloads).toEqual([]);
    expect(plan.trash).toEqual(["f1"]);
  });

  it("treats a copy the user trashed in Drive as a delete", () => {
    const plan = planBookSync(
      input({
        books: [book("a", 100)],
        drive: [copy("f1", "a", { trashed: true })],
        seen: { f1: "a" },
        now: 900,
      }),
    );
    expect(plan.deletes).toEqual([{ hash: "a", at: 900 }]);
    expect(plan.uploads).toEqual([]);
    expect(plan.own).toEqual([deleted("a", 900)]);
  });

  it("takes no missing copy for a delete, and uploads the book again", () => {
    const books = [book("a", 100), book("b", 100), book("c", 100)];
    const seen = { f1: "a", f2: "b", f3: "c" };
    const empty = planBookSync(input({ books, seen }));
    expect(empty.deletes).toEqual([]);
    expect(empty.uploads.map((b) => b.hash)).toEqual(["a", "b", "c"]);
    expect(empty.own.filter((e) => e.deleted)).toEqual([]);
    // Partly missing: only the copy Google says is in the trash counts.
    const part = planBookSync(
      input({
        books,
        seen,
        drive: [copy("f1", "a"), copy("f2", "b", { trashed: true })],
        now: 900,
      }),
    );
    expect(part.deletes).toEqual([{ hash: "b", at: 900 }]);
    expect(part.uploads.map((b) => b.hash)).toEqual(["c"]);
  });

  it("does not take a trashed duplicate for a delete when the kept copy is missing", () => {
    const plan = planBookSync(
      input({
        books: [book("a", 100)],
        drive: [copy("late", "a", { trashed: true })],
        seen: { early: "a", late: "a" },
      }),
    );
    expect(plan.deletes).toEqual([]);
    expect(plan.uploads.map((b) => b.hash)).toEqual(["a"]);
  });

  it("does not take Readmax's own trash for a web delete", () => {
    // Re-added at 500 after a delete at 200 that trashed the old copy.
    const plan = planBookSync(
      input({
        books: [book("a", 500)],
        remote: [[deleted("a", 200)]],
        drive: [copy("f1", "a", { trashed: true })],
        seen: { f1: "a" },
      }),
    );
    expect(plan.deletes).toEqual([]);
    expect(plan.uploads.map((b) => b.hash)).toEqual(["a"]);
  });

  it("keeps the oldest of two copies of the same book", () => {
    const plan = planBookSync(
      input({
        books: [book("a")],
        drive: [
          copy("late", "a", { createdTime: "2026-12-16T00:00:09Z" }),
          copy("early", "a", { createdTime: "2026-12-16T00:00:01Z" }),
        ],
      }),
    );
    expect(plan.trash).toEqual(["late"]);
    expect(plan.uploads).toEqual([]);
    expect(plan.seen).toEqual({ early: "a", late: "a" });
  });

  it("leaves a second folder's copy of the same book alone", () => {
    const drive = [
      copy("f1", "a"),
      copy("f2", "a", {
        folder: "extra",
        createdTime: "2026-12-22T00:00:00Z",
      }),
    ];
    const plan = planBookSync(input({ books: [book("a")], drive }));
    expect(plan.trash).toEqual([]);
    expect(plan.uploads).toEqual([]);
    // A book deleted in Readmax goes from both.
    const gone = planBookSync(
      input({ deleted: [{ hash: "a", deletedAt: 300 }], drive }),
    );
    expect(gone.trash).toEqual(["f1", "f2"]);
  });

  it("counts a copy moved out of the Readmax folder: no second upload", () => {
    const plan = planBookSync(
      input({
        books: [book("a")],
        drive: [copy("f1", "a", { folder: null })],
        seen: { f1: "a" },
      }),
    );
    expect(plan.uploads).toEqual([]);
    expect(plan.trash).toEqual([]);
    expect(plan.deletes).toEqual([]);
    expect(plan.seen).toEqual({ f1: "a" });
  });

  it("downloads a book whose only copy was moved out", () => {
    const plan = planBookSync(
      input({
        remote: [[present("a", 100)]],
        drive: [copy("f1", "a", { folder: null })],
      }),
    );
    expect(plan.downloads.map((d) => d.id)).toEqual(["f1"]);
  });

  // Copies outside were invisible until 0.5.8. Seeing them must not send one
  // to the trash: the user put them there.
  it("never trashes copies outside the Readmax folder, alike or not", () => {
    const plan = planBookSync(
      input({
        books: [book("a")],
        drive: [
          copy("f1", "a", { folder: null }),
          copy("f2", "a", { folder: null }),
          copy("f3", "a"),
        ],
      }),
    );
    expect(plan.trash).toEqual([]);
  });

  it("trashes only the Readmax folder's copy of a deleted book", () => {
    const plan = planBookSync(
      input({
        deleted: [{ hash: "a", deletedAt: 200 }],
        drive: [copy("f1", "a", { folder: null }), copy("f2", "a")],
      }),
    );
    expect(plan.trash).toEqual(["f2"]);
    expect(plan.downloads).toEqual([]);
  });

  it("lists every book here and its deletes in this device's file", () => {
    const plan = planBookSync(
      input({
        books: [book("b", 100)],
        deleted: [{ hash: "a", deletedAt: 50 }],
      }),
    );
    expect(plan.own.map((e) => [e.hash, e.deleted, e.at])).toEqual([
      ["a", true, 50],
      ["b", false, 100],
    ]);
  });
});

describe("planBookSync, one direction", () => {
  it("send only: uploads, but takes no book and no delete from elsewhere", () => {
    const plan = planBookSync(
      input({
        direction: "send",
        books: [book("a", 100), book("w", 100), book("n", 100)],
        remote: [[present("c", 200), deleted("a", 300)]],
        drive: [copy("1", "c"), copy("2", "a")],
        seen: { "9": "w" },
      }),
    );
    expect(plan.downloads).toEqual([]);
    expect(plan.deletes).toEqual([]);
    // Gone from Drive's web page: this device brings it back.
    expect(plan.trash).toEqual([]);
    expect(plan.uploads.map((b) => b.hash).sort()).toEqual(["n", "w"]);
    expect(plan.own.map((e) => [e.hash, e.deleted])).toEqual([
      ["a", false],
      ["n", false],
      ["w", false],
    ]);
  });

  it("send only: leaves a newer change made elsewhere alone", () => {
    // Deleted elsewhere: no upload, or the two devices would undo each
    // other for ever. Added again elsewhere: that copy stays.
    const plan = planBookSync(
      input({
        direction: "send",
        books: [book("a", 100)],
        deleted: [{ hash: "b", deletedAt: 100 }],
        remote: [[deleted("a", 300), present("b", 300)]],
        drive: [copy("1", "b")],
      }),
    );
    expect(plan.uploads).toEqual([]);
    expect(plan.deletes).toEqual([]);
    expect(plan.trash).toEqual([]);
    expect(plan.waitingForUpload).toEqual([]);
  });

  it("keeps a receiver's book if the Drive copy disappears without a main device delete", () => {
    const plan = planBookSync(
      input({
        direction: "receive",
        books: [book("a")],
        remote: [[present("a", 100)]],
        seen: { f1: "a" },
      }),
    );
    expect(plan.deletes).toEqual([]);
  });

  it("receive only: takes books and deletes, sends and trashes nothing", () => {
    const plan = planBookSync(
      input({
        direction: "receive",
        books: [book("a", 100), book("n", 100)],
        deleted: [{ hash: "x", deletedAt: 500 }],
        remote: [[present("c", 200), deleted("a", 300), present("x", 50)]],
        drive: [
          copy("1", "c"),
          copy("2", "c", { createdTime: "2026-12-17T00:00:00Z" }),
          copy("3", "a"),
          copy("4", "x"),
        ],
      }),
    );
    expect(plan.downloads.map((d) => d.id)).toEqual(["1"]);
    expect(plan.deletes).toEqual([{ hash: "a", at: 300 }]);
    expect(plan.uploads).toEqual([]);
    expect(plan.trash).toEqual([]);
  });
});
