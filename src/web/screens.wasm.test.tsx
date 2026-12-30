// @vitest-environment jsdom
// The apps' own screens over the real library, as a browser shows them. jsdom
// draws nothing, so reading a book is checked by hand.
import { readFileSync } from "node:fs";
import { initSync, Library } from "readmax-core";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import type { Pick } from "./core";
import { memoryFiles } from "./files";
import { LibraryService } from "./service";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const pick: Pick = async (file, name, mtime) => {
  const bytes = new Uint8Array(await file.arrayBuffer());
  return {
    name,
    size: bytes.length,
    mtime,
    read: (start, end) => bytes.slice(start, end),
  };
};

vi.mock("./client", () => ({
  startLibrary: () => {
    const service = new LibraryService(
      Library.open_in_memory(1),
      memoryFiles(),
      pick,
    );
    return Promise.resolve({
      kept: "browser",
      call: (command: string, args?: Record<string, unknown>) =>
        service.answer(command, args),
      close: () => Promise.resolve(),
    });
  },
}));

const errors: string[] = [];
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const settle = () => act(() => wait(80));

beforeAll(() => {
  initSync({ module: readFileSync("src/web/pkg/readmax_web_bg.wasm") });
  // jsdom lacks these; nothing here depends on their answers.
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );

  Object.defineProperty(navigator, "locks", {
    value: {
      request: (_: string, __: object, held: (lock: object) => unknown) =>
        Promise.resolve(held({})),
    },
  });
  // Each test loads the page's code anew; a name can be registered once.
  const { define } = customElements;
  customElements.define = (name, element) => {
    if (!customElements.get(name)) define.call(customElements, name, element);
  };
  window.scrollTo = () => {};
  Element.prototype.scrollIntoView = () => {};
});

let root: ReturnType<typeof createRoot> | null = null;
/** Each test loads the page's code anew, but all share one window: the last
 *  page's Back listener would answer for the next one. */
const listen = window.addEventListener.bind(window);
let page = new AbortController();
window.addEventListener = (
  name: string,
  heard: EventListenerOrEventListenerObject,
  options?: boolean | AddEventListenerOptions,
) =>
  listen(name, heard, name === "popstate" ? { signal: page.signal } : options);

beforeEach(async () => {
  vi.resetModules();
  page = new AbortController();
  localStorage.clear();
  sessionStorage.clear();
  errors.length = 0;
  // Every failure the app meets is logged, a hidden command's too.
  vi.spyOn(console, "error").mockImplementation((...m) => {
    errors.push(m.join(" "));
  });
  const { default: WebShell } = await import("./WebShell");
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(<WebShell />));
  await settle();
});

afterEach(async () => {
  await act(async () => root?.unmount());
  page.abort();
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

const text = () => document.body.textContent;
const buttons = () => [...document.querySelectorAll("button")];
const named = (name: string) =>
  buttons().find(
    (b) =>
      b.getAttribute("aria-label") === name ||
      (b.textContent ?? "").trim().startsWith(name),
  );
async function press(name: string) {
  const button = named(name);
  if (!button)
    throw new Error(
      `no button "${name}" among: ${buttons()
        .map((b) => b.getAttribute("aria-label") ?? b.textContent)
        .join(" | ")}`,
    );
  await act(async () => button.click());
  await settle();
}

const emma = () =>
  new File(
    [
      "<FictionBook><description><title-info><book-title>Emma</book-title></title-info></description><body><p>Text</p></body></FictionBook>",
    ],
    "emma.fb2",
  );

async function drop(...files: File[]) {
  const e = new Event("drop", { bubbles: true, cancelable: true });
  Object.assign(e, { dataTransfer: { files, items: [], types: ["Files"] } });
  await act(async () => void window.dispatchEvent(e));
  await settle();
}

it("opens on the library, and says what an empty one is", () => {
  expect(text()).toContain("All books");
  expect(text()).toContain("stay in this browser");
  expect(named("Add books")).toBeDefined();
  // The apps ask where books live; a browser has no folders.
  expect(text()).not.toContain("Where your books live");
  expect(errors).toEqual([]);
});

it("shows nothing that a browser cannot do", async () => {
  for (const name of ["Account", "Internet", "My files"])
    expect(named(name)).toBeUndefined();
  await press("Add books");
  expect(text()).not.toContain("Add a folder");
  expect(text()).not.toContain("Catalogs");
});

it("adds a dropped book, and says once that it is there already", async () => {
  await drop(emma());
  expect(named("Open Emma")).toBeDefined();
  expect(text()).toContain("Added Emma.");
  await drop(emma());
  expect(text()).toContain("already");
  expect(errors).toEqual([]);
});

it("says what a dropped file that is no book can be, without folders", async () => {
  await drop(new File(["x"], "notes.txt"));
  expect(text()).toContain("Left out notes.txt");
  expect(text()).not.toContain("folders");
});

it("says why, when several files cannot be added", async () => {
  // One id: it reads 1 KB at 1, 4 and 16 KB, and byte 3000 is in none.
  const twin = (c: string) =>
    new File([" ".repeat(3000) + c + " ".repeat(5000)], `${c}.fb2`);
  await drop(twin("a"));
  await drop(twin("b"), twin("c"));
  expect(text()).toContain("Could not add 2 files");
  expect(text()).toContain('b.fb2: Readmax cannot tell it from "a.fb2"');
});

it("calls no hidden command from any page", async () => {
  await drop(emma());
  await act(async () =>
    document.querySelector<HTMLElement>("button.book-text")!.click(),
  );
  await settle();
  expect(text()).toContain("emma.fb2");
  expect(text()).not.toMatch(/SD card|browser:/);
  await press("Remove from library");
  expect(text()).toContain("What this browser keeps of it goes too");
  await press("Cancel");
  await press("Close");
  for (const page of [
    "Text",
    "Colours",
    "Pages",
    "Library problems",
    "About",
  ]) {
    await press("Settings");
    await press(page);
  }
  expect(text()).toContain("only in this browser");
  await press("All books");
  expect(errors).toEqual([]);
});
