// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

const deleteBook = vi.fn<(hash: string) => Promise<void>>(
  async () => undefined,
);
vi.mock("../library", () => ({
  deleteBook: (hash: string) => deleteBook(hash),
  changeShelves: vi.fn(),
  createShelf: vi.fn(),
}));
vi.mock("../../sync/books/bookSync", () => ({ bookSyncSoon: vi.fn() }));

const { SelectionBar } = await import("./SelectionBar");

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  document.body.innerHTML = "";
  deleteBook.mockClear();
});

function show(hashes: string[]) {
  const run = vi.fn<(change: () => Promise<void>, done: string) => void>(
    (change) => void change(),
  );
  const host = document.createElement("div");
  document.body.append(host);
  act(() =>
    createRoot(host).render(
      <SelectionBar
        hashes={hashes}
        visible={hashes}
        shelf={null}
        tree={[]}
        onSelectAll={vi.fn()}
        onCancel={vi.fn()}
        run={run}
        place={null}
        say={vi.fn()}
      />,
    ),
  );
  const button = (label: string) =>
    [...document.querySelectorAll<HTMLButtonElement>("button")].find(
      (b) => b.textContent === label,
    );
  return { button, run };
}

// The user (2026-12-17): "Allow me to delete multiple if I select multiple,
// flexibility should always exist".
describe("removing selected books", () => {
  it("offers Remove from library for several books, and asks first", async () => {
    const { button, run } = show(["a", "b", "c"]);
    act(() => button("Remove from library")!.click());
    expect(document.body.textContent).toContain(
      "Remove these 3 books and their reading progress from Readmax?",
    );
    expect(deleteBook).not.toHaveBeenCalled();
    await act(async () => button("Remove 3 books")!.click());
    expect(deleteBook.mock.calls.map(([h]) => h)).toEqual(["a", "b", "c"]);
    expect(run.mock.calls[0][1]).toBe("Removed 3 books.");
  });

  it("removes nothing on Cancel", () => {
    const { button } = show(["a", "b"]);
    act(() => button("Remove from library")!.click());
    act(() => button("Cancel")!.click());
    expect(deleteBook).not.toHaveBeenCalled();
  });
});
