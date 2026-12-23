// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import type { BookEntry } from "../../library/books";
import { book } from "../../library/testing";
import { onSettingsChanged } from "../../sync/signals";

vi.mock("../../library/books", () => ({
  getPosition: vi.fn(async () => null),
  readBook: vi.fn(async () => new ArrayBuffer(8)),
  toFile: () => new File([], "x.epub"),
}));
vi.mock("../../sync/sync", () => ({ syncBeforeOpen: vi.fn(async () => {}) }));

const { useBookFile } = await import("./useBookFile");

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  document.body.innerHTML = "";
});

function Host({ entry }: { entry: BookEntry }) {
  const [load] = useBookFile(entry);
  return <p>{load.kind}</p>;
}

/** How often sync was told of a change while `entry` opened. */
async function toldOnOpening(entry: BookEntry) {
  const told = vi.fn();
  const stop = onSettingsChanged(told);
  const host = document.createElement("div");
  document.body.append(host);
  await act(async () => createRoot(host).render(<Host entry={entry} />));
  stop();
  expect(host.textContent).toBe("ready");
  return told.mock.calls.length;
}

// Rust drops the To read mark when it records the open (store/books.rs).
it("tells sync when opening a book took its To read mark", async () => {
  expect(await toldOnOpening(book({ readMark: "toRead" }))).toBe(1);
  expect(await toldOnOpening(book({ readMark: "finished" }))).toBe(0);
  expect(await toldOnOpening(book({}))).toBe(0);
});
