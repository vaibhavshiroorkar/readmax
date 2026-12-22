import { describe, expect, it } from "vitest";
import {
  alreadyText,
  countProblems,
  findProblems,
  pairKey,
  pairKeys,
  possibleDuplicates,
  type Failure,
} from "./problems";
import { book } from "./testing";

const none = new Set<string>();
const dune = (over = {}) =>
  book({ title: "Dune", author: "Frank Herbert", ...over });
const hashes = (groups: { hash: string }[][]) =>
  groups.map((g) => g.map((b) => b.hash));

describe("possible duplicates", () => {
  it("lists books with one title and author, whatever the case and marks", () => {
    const a = dune({ addedAt: 1 });
    const b = dune({ title: "DUNE!", author: "frank  herbert", addedAt: 2 });
    expect(hashes(possibleDuplicates([b, a], none))).toEqual([
      [a.hash, b.hash],
    ]);
  });

  it("never goes by the title or the file name alone", () => {
    const other = dune({ author: "Someone Else" });
    const unknown = dune({ author: null });
    const named = [1, 2].map(() =>
      book({ fileName: "Dune.epub", author: "Frank Herbert" }),
    );
    expect(
      possibleDuplicates(
        [dune(), other, unknown, dune({ author: null })],
        none,
      ),
    ).toEqual([]);
    expect(possibleDuplicates(named, none)).toEqual([]);
  });

  it("tells the volumes of a series apart", () => {
    const one = dune({ series: "Saga", seriesIndex: 1, addedAt: 1 });
    const two = dune({ series: "Saga", seriesIndex: 2, addedAt: 2 });
    const oneAgain = dune({ series: "Saga", seriesIndex: 1, addedAt: 3 });
    expect(possibleDuplicates([one, two], none)).toEqual([]);
    expect(hashes(possibleDuplicates([one, two, oneAgain], none))).toEqual([
      [one.hash, oneAgain.hash],
    ]);
  });

  it("leaves out a kept pair, and lists a third copy that comes later", () => {
    const [a, b, c] = [1, 2, 3].map((addedAt) => dune({ addedAt }));
    const kept = new Set(pairKeys([a, b]));
    expect(kept).toEqual(new Set([pairKey(b.hash, a.hash)]));
    expect(possibleDuplicates([a, b], kept)).toEqual([]);
    expect(hashes(possibleDuplicates([a, b, c], kept))).toEqual([
      [a.hash, c.hash],
    ]);
  });

  it("leaves a missing book to its own section", () => {
    expect(possibleDuplicates([dune(), dune({ copies: 0 })], none)).toEqual([]);
  });
});

describe("the problems page", () => {
  const failure = (over: Partial<Failure>): Failure => ({
    id: 1,
    name: "bad.epub",
    message: "no access",
    hash: null,
    path: "C:/bad.epub",
    folderId: null,
    ...over,
  });

  it("counts every row", () => {
    const gone = book({ title: "Gone", copies: 0 });
    const twice = book({ title: "Twice", copies: 2 });
    const files = ["C:/a.epub", "C:/b.epub"].map((path) => ({
      path,
      name: path,
      folderId: 1,
      size: 1,
    }));
    const recorded = {
      failures: [
        failure({}),
        failure({ id: 2, hash: twice.hash, path: null }),
        failure({ id: 3, hash: "left the library", path: null }),
      ],
      extras: [{ hash: twice.hash, files }],
    };
    const all = [gone, twice, dune(), dune()];
    const p = findProblems(all, recorded, none);
    expect(p.failed.map((f) => f.book?.title ?? f.failure.name)).toEqual([
      "bad.epub",
      "Twice",
    ]);
    expect(p.missing).toEqual([gone]);
    expect(countProblems(p)).toBe(5);
    expect(findProblems(all, recorded, new Set([twice.hash])).extras).toEqual(
      [],
    );
  });

  it("a book also kept outside the folders is no problem", () => {
    const b = book({ copies: 2 });
    const p = findProblems([b], { failures: [], extras: [] }, none);
    expect(countProblems(p)).toBe(0);
  });
});

describe("a book that is already there", () => {
  it("is named, and several are counted", () => {
    expect(alreadyText([])).toBeNull();
    expect(alreadyText(["Dune"])).toBe("Dune is already in your library.");
    expect(alreadyText(["Dune", "Emma"])).toBe(
      "2 books are already in your library.",
    );
  });
});
