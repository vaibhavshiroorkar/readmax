// @vitest-environment jsdom
import { act, useLayoutEffect } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BookEntry } from "../../library/books";
import { announceSynced } from "../../sync/signals";
import { useSnackbar } from "../../ui/Snackbar";
import type { FoliateView, RelocateDetail } from "../engine/foliate";
import { mergeMarks, newBookmark, type Mark } from "./marks";
import { useBookmarks } from "./useBookmarks";

const db = vi.hoisted(() => ({ marks: [] as Mark[], fail: false }));
const syncSoon = vi.hoisted(() => vi.fn());
vi.mock("../../sync/sync", () => ({ syncSoon }));
vi.mock("../../util/log", () => ({
  logFailure: (_tag: string, e: Error) => e.message,
}));
vi.mock("./marksApi", () => ({
  marksSignal: (hash: string) => `marks.${hash}`,
  bookMarks: async (hash: string) =>
    db.marks.filter((m) => m.hash === hash && !m.deleted),
  saveMarks: async (marks: Mark[]) => {
    if (db.fail) throw new Error("disk full");
    db.marks = mergeMarks(db.marks, marks);
    return [];
  },
}));
(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const at = (paragraph: number): RelocateDetail => ({
  cfi: `epubcfi(/6/4!/4/${paragraph * 2},/1:0,/1:90)`,
  fraction: paragraph / 10,
  tocItem: { label: " Chapter 4 ", href: "c4" },
  range: { toString: () => `Paragraph  ${paragraph}` } as Range,
});
const view = { isFixedLayout: false } as FoliateView;
const onError = vi.fn();
let hook: ReturnType<typeof useBookmarks>;

function Host({ location }: { location: RelocateDetail }) {
  const snack = useSnackbar();
  const entry = { hash: "h1", format: "epub" } as BookEntry;
  const bookmarks = useBookmarks(entry, view, location, snack, onError);
  useLayoutEffect(() => {
    hook = bookmarks;
  });
  return <div>{snack.element}</div>;
}

async function open(paragraph: number) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const go = (p: number) =>
    act(async () => root.render(<Host location={at(p)} />));
  await go(paragraph);
  return { host, go };
}

beforeEach(() => {
  db.marks = [];
  db.fail = false;
  syncSoon.mockClear();
  onError.mockClear();
});
afterEach(() => {
  document.body.innerHTML = "";
});

describe("useBookmarks", () => {
  it("adds one to the page with its chapter and words, and takes it away", async () => {
    const { go } = await open(1);
    expect(hook.here).toBe(false);
    await act(async () => hook.toggle());
    expect(hook.here).toBe(true);
    expect(db.marks).toHaveLength(1);
    expect(db.marks[0]).toMatchObject({
      hash: "h1",
      chapter: "Chapter 4",
      text: "Paragraph 1",
    });
    expect(syncSoon).toHaveBeenCalledOnce();
    await go(2);
    expect(hook.here).toBe(false);
    await go(1);
    await act(async () => hook.toggle());
    expect(hook.here).toBe(false);
    expect(hook.list).toEqual([]);
    expect(db.marks[0].deleted).toBe(true);
  });

  it("lists in book order, removes, and brings back with Undo", async () => {
    const { host, go } = await open(3);
    await act(async () => hook.toggle());
    await go(1);
    await act(async () => hook.toggle());
    const texts = () => hook.list.map((m) => m.text);
    expect(texts()).toEqual(["Paragraph 1", "Paragraph 3"]);
    await act(async () => hook.remove(hook.list[0]));
    expect(texts()).toEqual(["Paragraph 3"]);
    const undo = host.querySelector<HTMLElement>(".snackbar-action")!;
    await act(async () => undo.click());
    expect(texts()).toEqual(["Paragraph 1", "Paragraph 3"]);
    expect(db.marks.every((m) => !m.deleted)).toBe(true);
  });

  it("shows what another device added, once sync says so", async () => {
    await open(1);
    const place = { kind: "cfi" as const, snippet: null, fraction: 0.1 };
    const cfi = at(1).cfi;
    db.marks = [newBookmark("h1", { ...place, cfi }, null, "phone", 1)];
    await act(async () => announceSynced(["marks.other"]));
    expect(hook.list).toEqual([]);
    await act(async () => announceSynced(["marks.h1"]));
    expect(hook.here).toBe(true);
  });

  it("says so when it cannot save, and shows what is stored", async () => {
    await open(1);
    db.fail = true;
    await act(async () => hook.toggle());
    expect(onError).toHaveBeenCalledWith(
      expect.stringContaining("Could not save the bookmark"),
    );
    expect(hook.here).toBe(false);
  });
});
