// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import type { FoliateView } from "../engine/foliate";
import { chapterText, textRoot } from "../text/chapterText";
import { excerpt, findInBook, MAX_HITS, type FindBatch } from "./findInBook";
import { matchRanges } from "./findMarks";

vi.mock("../../util/log", () => ({
  logFailure: (_tag: string, e: Error) => e.message,
}));

const html = (body: string) =>
  new DOMParser().parseFromString(`<body>${body}</body>`, "text/html");

type Chapter = string | Error | { str?: string; hasEOL?: boolean }[];

function bookOf(chapters: Chapter[], isFixedLayout = false) {
  const opened: number[] = [];
  const sections = chapters.map((chapter, i) =>
    Array.isArray(chapter)
      ? { getText: async () => chapter }
      : {
          createDocument: async () => {
            opened.push(i);
            if (chapter instanceof Error) throw chapter;
            return html(chapter);
          },
        },
  );
  const view = {
    isFixedLayout,
    book: { sections },
    getCFI: (index: number, range: Range) => `${index}:${range}`,
    getProgressOf: (index: number) => ({
      tocItem: { label: ` Chapter ${index + 1} ` },
    }),
  } as unknown as FoliateView;
  return { view, opened };
}

async function run(
  view: FoliateView,
  query: string,
  abort = new AbortController(),
) {
  const batches: FindBatch[] = [];
  for await (const b of findInBook(view, query, abort.signal)) batches.push(b);
  return {
    hits: batches.flatMap((b) => b.hits),
    last: batches[batches.length - 1],
  };
}

describe("chapterText", () => {
  it("keeps the words of two paragraphs apart, and inline ones together", () => {
    const doc = html("<p>one</p><p>two<br>thr<b>ee</b></p><script>no</script>");
    expect(chapterText(textRoot(doc)).raw.trim()).toBe("one  two  three");
  });

  it("gives a range that crosses elements and stays inside them", () => {
    const [range] = matchRanges(html("<p>th<b>ree</b></p><p>x</p>"), "three");
    expect(range.toString()).toBe("three");
    expect(range.endContainer.textContent).toBe("ree");
  });
});

describe("findInBook", () => {
  it("lists every match in book order with its chapter and place", async () => {
    const { view } = bookOf(["<p>Emma. EMMA</p>", "<p>no</p>", "<p>emma</p>"]);
    const { hits, last } = await run(view, "emma");
    expect(hits.map((h) => [h.section, h.nth, h.place, h.chapter])).toEqual([
      [0, 0, "0:Emma", "Chapter 1"],
      [0, 1, "0:EMMA", "Chapter 1"],
      [2, 0, "2:emma", "Chapter 3"],
    ]);
    expect(last).toMatchObject({ progress: 1, more: false, failed: 0 });
  });

  it("reads PDF pages and counts the ones without text", async () => {
    const line = [{ str: "a dark", hasEOL: true }, { str: "night" }];
    const { view } = bookOf([[], line, [{ str: "" }]], true);
    const { hits, last } = await run(view, "dark night");
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ place: 1, match: "dark night" });
    expect(last.empty).toBe(2);
  });

  it("stops at the limit and says there is more", async () => {
    const { view, opened } = bookOf(["x ".repeat(MAX_HITS + 1), "x"]);
    const { hits, last } = await run(view, "x");
    expect(hits).toHaveLength(MAX_HITS);
    expect(last.more).toBe(true);
    expect(opened).toEqual([0]);
  });

  it("says nothing of more when the matches just fit", async () => {
    const { view } = bookOf(["x ".repeat(MAX_HITS), "none"]);
    expect((await run(view, "x")).last.more).toBe(false);
  });

  it("goes on past a chapter it cannot read", async () => {
    const { view } = bookOf([new Error("broken"), "<p>emma</p>"]);
    const { hits, last } = await run(view, "emma");
    expect(hits).toHaveLength(1);
    expect(last.failed).toBe(1);
  });

  it("stops when cancelled", async () => {
    const abort = new AbortController();
    const { view, opened } = bookOf(["emma", "emma", "emma"]);
    const first = view.book.sections[0];
    const open = first.createDocument!;
    first.createDocument = () => {
      abort.abort();
      return open();
    };
    expect((await run(view, "emma", abort)).hits).toEqual([]);
    expect(opened).toEqual([0]);
  });
});

describe("excerpt", () => {
  it("cuts between words and marks the cut", () => {
    const raw = `${"alpha ".repeat(20)}said Emma  now${" omega".repeat(30)}`;
    const start = raw.indexOf("Emma");
    const cut = excerpt(raw, start, start + 4);
    expect(cut.before).toMatch(/^\.\.\.alpha .*said $/);
    expect(cut.match).toBe("Emma");
    expect(cut.after).toMatch(/^ now .*omega\.\.\.$/);
  });

  it("leaves a short text whole", () => {
    expect(excerpt("Mr. Emma x", 4, 8)).toEqual({
      before: "Mr. ",
      match: "Emma",
      after: " x",
    });
  });
});
