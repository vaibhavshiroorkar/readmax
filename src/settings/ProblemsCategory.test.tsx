// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { book } from "../library/testing";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({
  invoke,
  addPluginListener: vi.fn(),
  convertFileSrc: (p: string) => p,
}));
vi.mock("../sync/books/bookSync", () => ({ bookSyncSoon: vi.fn() }));
vi.mock("../sync/useSync", () => ({ useSyncStatus: () => ({ on: true }) }));
vi.mock("../ui/useBackLayer", () => ({ useBackLayer: () => undefined }));

const { ProblemsCategory } = await import("./ProblemsCategory");

const emma = book({ title: "Emma", copies: 2 });
const files = ["C:/Books/Emma.epub", "C:/Books/Old/Emma.epub"].map((path) => ({
  path,
  name: "Emma.epub",
  folderId: 1,
  size: 10,
}));
const [one, two] = [1, 2].map((addedAt) =>
  book({ title: "Dune", author: "Frank Herbert", addedAt }),
);

const keep = vi.fn();
const show = vi.fn();

beforeEach(() => {
  invoke.mockReset();
  show.mockReset();
  act(() => {
    createRoot(document.body.appendChild(document.createElement("div"))).render(
      <ProblemsCategory
        state={{
          problems: {
            failed: [],
            missing: [],
            extras: [{ book: emma, files }],
            possible: [[one, two]],
          },
          count: 2,
          keep,
        }}
        onOpen={() => undefined}
        onChanged={async () => undefined}
        snack={{ show, dismiss: vi.fn() }}
      />,
    );
  });
});
afterEach(() => {
  document.body.innerHTML = "";
});

const press = (label: string) =>
  act(async () => {
    const buttons = [...document.querySelectorAll("button")];
    buttons.find((b) => b.textContent === label)!.click();
  });
const pickSecond = () =>
  act(async () =>
    document
      .querySelectorAll<HTMLInputElement>(".problem-choice input")[1]
      .click(),
  );

describe("Library problems", () => {
  it("deletes no file before the sheet's own Delete, then keeps the chosen one", async () => {
    invoke.mockResolvedValue({ deleted: 1, differ: false, failed: [] });
    await press("Keep one copy");
    const fate = () => document.querySelector(".problem-fate")!.textContent;
    expect(fate()).toContain(files[1].path);
    await pickSecond();
    expect(fate()).toContain(files[0].path);
    expect(fate()).not.toContain(files[1].path);
    expect(invoke).not.toHaveBeenCalled();
    await press("Delete 1 file");
    expect(invoke.mock.calls).toEqual([
      ["keep_one_copy", { hash: emma.hash, keep: files[1].path }],
    ]);
  });

  it("offers Keep both when the files turn out to differ", async () => {
    invoke.mockResolvedValue({ deleted: 0, differ: true, failed: [] });
    await press("Keep one copy");
    await press("Delete 1 file");
    const said = show.mock.calls[0][0];
    expect(said.text).toContain("nothing was deleted");
    said.action.run();
    expect(keep).toHaveBeenCalledWith([emma.hash]);
  });

  it("removes the other book, not the chosen one", async () => {
    await press("Choose one");
    await pickSecond();
    expect(invoke).not.toHaveBeenCalled();
    await press("Remove 1 book");
    expect(invoke.mock.calls).toEqual([["delete_book", { hash: one.hash }]]);
  });
});
