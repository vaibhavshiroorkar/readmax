// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BookEntry } from "../books";
import type { SnackInput } from "../../ui/snackStack";
import { MyFiles } from "./MyFiles";

const calls: { cmd: string; args: Record<string, unknown> }[] = [];
let answers: Record<string, (args: Record<string, unknown>) => unknown> = {};

vi.mock("@tauri-apps/api/core", () => ({
  invoke: (cmd: string, args: Record<string, unknown> = {}) => {
    calls.push({ cmd, args });
    const answer = answers[cmd];
    if (!answer) return Promise.resolve(null);
    try {
      return Promise.resolve(answer(args));
    } catch (e) {
      return Promise.reject(e as Error);
    }
  },
}));

vi.mock("../../util/log", () => ({
  logFailure: (_tag: string, e: unknown) =>
    e instanceof Error ? e.message : String(e),
}));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const ROOT = "C:\\Books\\Readmax";
const book = (hash: string, progress: number | null) =>
  ({ hash, progress, title: hash }) as unknown as BookEntry;

let said: SnackInput[] = [];
let opened: BookEntry[] = [];

beforeEach(() => {
  calls.length = 0;
  said = [];
  opened = [];
  window.matchMedia = ((q: string) => ({
    matches: false,
    media: q,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })) as unknown as typeof window.matchMedia;
  answers = {
    files_locations: () => ({
      folders: [
        { folderId: 1, path: ROOT, books: 2, bytes: 2048, main: true },
        { folderId: 2, path: "D:\\Comics", books: 0, bytes: 0, main: false },
      ],
      elsewhere: 0,
    }),
    files_list: () => [
      {
        id: `${ROOT}\\Dune.epub`,
        name: "Dune.epub",
        isDir: false,
        size: 1258291,
        mtime: Date.UTC(2026, 11, 10, 12),
        hash: "dune",
      },
      {
        id: `${ROOT}\\Fantasy`,
        name: "Fantasy",
        isDir: true,
        size: 0,
        mtime: 0,
        hash: null,
      },
    ],
  };
});

afterEach(() => {
  document.body.innerHTML = "";
});

async function show(search = "") {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const render = (search: string) =>
    act(async () =>
      root.render(
        <MyFiles
          books={[book("dune", 0.34)]}
          search={search}
          onOpen={(b) => opened.push(b)}
          onDetails={() => undefined}
          onAddFolder={() => undefined}
          onChanged={() => Promise.resolve()}
          snack={{
            show: (s) => {
              said.push(s);
              return s.key ?? "k";
            },
            dismiss: () => undefined,
          }}
        />,
      ),
    );
  await render(search);
  return render;
}

const text = () => document.body.textContent ?? "";
const button = (label: string) =>
  [...document.querySelectorAll("button")].find(
    (b) => b.textContent?.trim() === label || b.ariaLabel === label,
  )!;
const row = (name: string) =>
  [...document.querySelectorAll<HTMLElement>(".fm-row")].find((r) =>
    r.textContent?.includes(name),
  )!;
const click = (el: Element) =>
  act(async () => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
const rightClick = (el: Element) =>
  act(async () => {
    el.dispatchEvent(
      new MouseEvent("contextmenu", { bubbles: true, cancelable: true }),
    );
  });

describe("My files", () => {
  it("starts at the library folders, main folder first, with sizes", async () => {
    await show();
    expect(text()).toContain("Readmax");
    expect(text()).toContain("Main folder");
    expect(text()).toContain("2 books, 2 KB");
    expect(text()).toContain("Comics");
  });

  // The user (2026-12-22): "ability to select which folder to keep as main
  // inside my files instead of settings".
  it("sets another folder as the main one", async () => {
    await show();
    expect(button("Options for Readmax")).toBeUndefined();
    await click(button("Options for Comics"));
    answers.set_main_folder = () => {
      answers.files_locations = () => ({
        folders: [
          { folderId: 2, path: "D:\\Comics", books: 0, bytes: 0, main: true },
          { folderId: 1, path: ROOT, books: 2, bytes: 2048, main: false },
        ],
        elsewhere: 0,
      });
      return null;
    };
    const option = [...document.querySelectorAll(".sheet button")].find((b) =>
      b.textContent?.startsWith("Set as main folder"),
    )!;
    expect(option.textContent).toContain("Books stay where they are.");
    await click(option);
    expect(calls.find((c) => c.cmd === "set_main_folder")?.args).toEqual({
      id: 2,
    });
    expect(row("Comics").textContent).toContain("Main folder");
    expect(row("Readmax").textContent).not.toContain("Main folder");
    expect(said.map((s) => s.text)).toEqual(["Comics is now the main folder."]);
  });

  it("opens the same options with a right-click, but not on the main folder", async () => {
    await show();
    await rightClick(row("Readmax").querySelector("button")!);
    expect(document.querySelector(".sheet")).toBeNull();
    await rightClick(row("Comics").querySelector("button")!);
    expect(document.querySelector(".sheet")?.textContent).toContain(
      "Set as main folder",
    );
  });

  it("says so when the main folder cannot be changed", async () => {
    await show();
    await click(button("Options for Comics"));
    answers.set_main_folder = () => {
      throw new Error("no library folder 2");
    };
    await click(
      [...document.querySelectorAll(".sheet button")].find((b) =>
        b.textContent?.startsWith("Set as main folder"),
      )!,
    );
    expect(said.map((s) => s.tone)).toEqual(["error"]);
  });

  it("opens a folder as a detailed list, folders first", async () => {
    await show();
    await click(row("Readmax").querySelector("button")!);
    expect(calls[calls.length - 2]).toEqual({
      cmd: "files_list",
      args: { folderId: 1, dir: ROOT },
    });
    const names = [...document.querySelectorAll(".fm-row .fm-name > span")].map(
      (s) => s.textContent,
    );
    expect(names).toEqual(["Fantasy", "Dune.epub"]);
    expect(row("Dune.epub").textContent).toContain("1.2 MB");
    expect(row("Dune.epub").textContent).toContain("34%");
    // The folder open in My files takes dropped books.
    expect(calls[calls.length - 1]).toEqual({
      cmd: "files_drop_target",
      args: { folderId: 1, dir: ROOT },
    });
  });

  it("opens a book from its row", async () => {
    await show();
    await click(row("Readmax").querySelector("button")!);
    await click(row("Dune.epub").querySelector("button")!);
    expect(opened.map((b) => b.hash)).toEqual(["dune"]);
  });

  it("selects with a right-click and deletes after asking", async () => {
    await show();
    await click(row("Readmax").querySelector("button")!);
    await rightClick(row("Dune.epub").querySelector("button")!);
    expect(text()).toContain("1 selected");
    answers.files_delete = () => ({ done: 1, skipped: [], gone: ["dune"] });
    await click(button("Delete"));
    expect(text()).toContain("It goes to the Recycle Bin.");
    expect(text()).toContain("every device");
    const sheet = document.querySelector(".sheet")!;
    await click(
      [...sheet.querySelectorAll("button")].find(
        (b) => b.textContent === "Delete",
      )!,
    );
    expect(calls.find((c) => c.cmd === "files_delete")?.args).toEqual({
      args: { folderId: 1, ids: [`${ROOT}\\Dune.epub`] },
    });
    expect(said.map((s) => s.text)).toContain("Deleted 1 item.");
  });

  it("offers to allow changes in a read-only Android folder", async () => {
    await show();
    await click(row("Readmax").querySelector("button")!);
    answers.files_new_folder = () => {
      throw new Error(
        "Readmax can only read this folder. Allow downloads to save books into it.",
      );
    };
    await click(button("Add"));
    await click(button("New folder"));
    const form = document.querySelector("form")!;
    await act(async () => {
      form.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      );
    });
    const last = said[said.length - 1];
    expect(last.text).toBe(
      "Readmax can only change this folder once you allow it.",
    );
    expect(last.action?.label).toBe("Allow changes");
  });

  it("filters the open folder by name", async () => {
    const render = await show();
    await click(row("Readmax").querySelector("button")!);
    await render("fant");
    const names = [...document.querySelectorAll(".fm-row .fm-name > span")].map(
      (s) => s.textContent,
    );
    expect(names).toEqual(["Fantasy"]);
  });
});
