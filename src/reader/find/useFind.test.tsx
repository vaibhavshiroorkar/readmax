// @vitest-environment jsdom
import { act, useLayoutEffect } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FoliateView, RelocateDetail } from "../engine/foliate";
import type { Hit } from "./findInBook";
import { groupHits, statusText } from "./FindSheet";
import { useFind, type Find, type FindResults } from "./useFind";

vi.mock("../../util/log", () => ({
  logFailure: (_tag: string, e: Error) => e.message,
}));
(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

/** Lets a search go on after each pause it makes for the page. */
const settle = async () => {
  await vi.advanceTimersByTimeAsync(20);
};

/** Chapter 1 takes longer than one slice of work, so the search always
 *  pauses once. Chapter 2 opens only when `release` is called. */
function slowBook() {
  let release = () => {};
  const opened: number[] = [];
  const doc = (words: string) =>
    new DOMParser().parseFromString(`<body>${words}</body>`, "text/html");
  const goTo = vi.fn(async () => ({}));
  const view = Object.assign(document.createElement("div"), {
    isFixedLayout: false,
    lastLocation: null,
    book: {
      sections: [
        {
          createDocument: async () => {
            opened.push(0);
            const start = performance.now();
            while (performance.now() - start < 20);
            return doc("emma and emma");
          },
        },
        {
          createDocument: () =>
            new Promise<Document>((resolve) => {
              opened.push(1);
              release = () => resolve(doc("emma knightley"));
            }),
        },
      ],
    },
    renderer: { getContents: () => [] },
    getCFI: (index: number, range: Range) =>
      `cfi-${index}-${range.startOffset}`,
    getProgressOf: () => ({ tocItem: null }),
    goTo,
  }) as unknown as FoliateView;
  return {
    view,
    goTo,
    opened,
    release: () =>
      act(async () => {
        release();
        await settle();
      }),
  };
}

let find: Find;
const at = (fraction: number): RelocateDetail => ({
  cfi: `at-${fraction}`,
  fraction,
});

function Host(props: {
  view: FoliateView;
  location: RelocateDetail;
  open: boolean;
}) {
  const current = useFind({ ...props, onJump: () => {} });
  useLayoutEffect(() => {
    find = current;
  });
  return null;
}

async function mount(view: FoliateView) {
  const root = createRoot(document.createElement("div"));
  const show = async (open: boolean, fraction = 0.34) => {
    act(() =>
      root.render(<Host view={view} location={at(fraction)} open={open} />),
    );
    // Apart from the render: its effects, which start a search, run at the
    // end of act.
    await act(settle);
  };
  await show(true);
  return show;
}

const typeWords = (words: string) =>
  act(async () => {
    find.type(words);
    await vi.advanceTimersByTimeAsync(300);
    await settle();
  });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("useFind", () => {
  it("searches once typing stops, and steps through and back", async () => {
    const { view, goTo, opened, release } = slowBook();
    const show = await mount(view);
    await act(async () => find.type("em"));
    expect(opened).toEqual([]);
    await typeWords("emma");
    await release();
    expect(find.results).toMatchObject({ running: false, progress: 1 });
    expect(find.results.hits).toHaveLength(3);

    await act(async () => find.goTo(1));
    await show(false, 0.5);
    expect(goTo).toHaveBeenLastCalledWith("cfi-0-9");
    expect(find.backLabel).toBe("34%");
    await act(async () => find.goTo(2));
    expect(find.active).toBe(2);

    await act(async () => find.goBack());
    expect(goTo).toHaveBeenLastCalledWith("at-0.34");
    expect(find.active).toBeNull();
    // The search icon shows the same results again.
    await show(true, 0.34);
    expect(find.results.hits).toHaveLength(3);
    expect(opened).toEqual([0, 1]);
  });

  it("stops when the sheet closes, and starts again when it opens", async () => {
    const { view, opened, release } = slowBook();
    const show = await mount(view);
    await typeWords("emma");
    await show(false);
    expect(find.results.running).toBe(false);
    await release();
    expect(find.results.progress).toBe(0);
    await show(true);
    expect(opened).toEqual([0, 1, 0, 1]);
    await release();
    expect(find.results.hits).toHaveLength(3);
  });

  it("searches words typed just before the sheet closed", async () => {
    const { view, opened, release } = slowBook();
    const show = await mount(view);
    await typeWords("emma");
    await release();
    await act(async () => find.type("knightley"));
    await show(false);
    expect(opened).toHaveLength(2);
    await show(true);
    await release();
    expect(find.results.query).toBe("knightley");
    expect(find.results.hits).toHaveLength(1);
  });

  it("drops the old search when the words change", async () => {
    const { view, release } = slowBook();
    await mount(view);
    await typeWords("emma");
    await typeWords("knightley");
    await release();
    expect(find.results).toMatchObject({ query: "knightley", running: false });
    expect(find.results.hits.map((h) => h.match)).toEqual(["knightley"]);
    await typeWords("");
    expect(find.results.query).toBe("");
    expect(find.results.hits).toEqual([]);
  });
});

describe("the sheet's words", () => {
  const results = (over: Partial<FindResults>): FindResults => ({
    query: "x",
    hits: [],
    progress: 1,
    running: false,
    more: false,
    empty: 0,
    failed: 0,
    ...over,
  });
  const hit = (section: number, chapter: string | null) =>
    ({ section, chapter }) as Hit;

  it("says when a PDF is a scan, or partly one", () => {
    expect(statusText(results({ empty: 9 }), "pdf", 9)).toBe(
      "This PDF is a scan: pictures of pages, with no text to search.",
    );
    expect(
      statusText(results({ empty: 2, hits: [hit(1, null)] }), "pdf", 9),
    ).toBe("1 found. 2 of 9 pages have no text to search.");
    expect(statusText(results({}), "epub", null)).toBe("Nothing found.");
    // A picture page is normal in a book of flowing text.
    expect(statusText(results({ empty: 1 }), "epub", null)).toBe(
      "Nothing found.",
    );
  });

  it("groups by chapter, and a PDF by page", () => {
    const hits = [hit(1, "One"), hit(2, "One"), hit(3, "Two")];
    expect(groupHits(hits, false).map((g) => [g.title, g.rows.length])).toEqual(
      [
        ["One", 2],
        ["Two", 1],
      ],
    );
    expect(groupHits(hits, true).map((g) => [g.title, g.page])).toEqual([
      ["One", "Page 2"],
      ["One", "Page 3"],
      ["Two", "Page 4"],
    ]);
    expect(groupHits([hit(4, null)], true)[0]).toMatchObject({
      title: "Page 5",
      page: null,
    });
  });
});
