import { describe, expect, it } from "vitest";
import type { BookEntry } from "./books";
import { keptText, planIncoming, type IncomingBooks } from "./incoming";

const book = (hash: string, title: string) =>
  ({ hash, title, customTitle: null, fileName: `${title}.epub` }) as BookEntry;

const result = (over: Partial<IncomingBooks>): IncomingBooks => ({
  opened: [],
  failed: [],
  ...over,
});

describe("planIncoming", () => {
  it("opens the one book that came in and offers to add it", () => {
    const dune = book("h1", "Dune");
    const plan = planIncoming(
      result({ opened: [{ book: dune, inLibrary: false }] }),
    );
    expect(plan.open).toBe(dune);
    expect(plan.offerAdd).toBe(true);
    expect(plan.notice).toBeNull();
    expect(plan.error).toBeNull();
  });

  it("does not offer to add a book the library already holds", () => {
    const plan = planIncoming(
      result({ opened: [{ book: book("h1", "Dune"), inLibrary: true }] }),
    );
    expect(plan.offerAdd).toBe(false);
  });

  it("opens the first of several and says where the rest are", () => {
    const plan = planIncoming(
      result({
        opened: [
          { book: book("h1", "Dune"), inLibrary: false },
          { book: book("h2", "Emma"), inLibrary: true },
        ],
      }),
    );
    expect(plan.open?.hash).toBe("h1");
    expect(plan.notice).toBe("Opened 2 books. The others are in All books.");
  });

  it("names what could not be opened", () => {
    const plan = planIncoming(result({ failed: ["Ghost.epub"] }));
    expect(plan.open).toBeNull();
    expect(plan.error).toBe("Could not open Ghost.epub.");
    expect(planIncoming(result({ failed: ["a", "b"] })).error).toBe(
      "Could not open 2 files.",
    );
  });

  it("does nothing when nothing came in", () => {
    const plan = planIncoming(result({}));
    expect(plan).toEqual({
      open: null,
      offerAdd: false,
      notice: null,
      error: null,
    });
  });
});

describe("keptText", () => {
  it("says what Add to library did", () => {
    expect(keptText("copied")).toBe("Added to your library.");
    expect(keptText("alreadyThere")).toBe("It is already in your library.");
    expect(keptText("noMainFolder")).toMatch(/library folder/);
  });
});
