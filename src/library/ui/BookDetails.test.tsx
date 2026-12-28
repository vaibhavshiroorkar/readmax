// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import type { BookEntry } from "../books";
import { setFavourite, setReadMark } from "../library";
import { book } from "../testing";

vi.mock("../library", () => ({
  bookFiles: vi.fn(async () => []),
  setReadMark: vi.fn(async () => undefined),
  setFavourite: vi.fn(async () => undefined),
  coverUrl: () => null,
}));
vi.mock("../../sync/books/bookSync", () => ({ bookSyncSoon: vi.fn() }));
vi.mock("../../ui/useNarrow", () => ({ useNarrow: () => false }));
vi.mock("./Cover", () => ({ Cover: () => null }));

const { BookDetails } = await import("./BookDetails");

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  document.body.innerHTML = "";
  vi.clearAllMocks();
});

async function show(entry: BookEntry) {
  const host = document.createElement("div");
  document.body.append(host);
  const onChanged = vi.fn(async () => {});
  await act(async () =>
    createRoot(host).render(
      <BookDetails
        book={entry}
        dir={{ cached: "", custom: "" }}
        onClose={vi.fn()}
        onChanged={onChanged}
      />,
    ),
  );
  const group = host.querySelector('[role="group"][aria-label="Status"]')!;
  const buttons = [...group.querySelectorAll("button")];
  return {
    host,
    onChanged,
    labels: buttons.map((b) => b.textContent),
    chosen: buttons
      .filter((b) => b.getAttribute("aria-pressed") === "true")
      .map((b) => b.textContent),
    press: (label: string) =>
      act(async () => buttons.find((b) => b.textContent === label)!.click()),
  };
}

it("marks a book by hand and reloads it", async () => {
  const { labels, chosen, press, onChanged } = await show(book({ hash: "a" }));
  expect(labels).toEqual(["Automatic", "To read", "Finished"]);
  expect(chosen).toEqual(["Automatic"]);
  await press("Finished");
  expect(setReadMark).toHaveBeenCalledWith(["a"], "finished");
  expect(onChanged).toHaveBeenCalledTimes(1);
});

it("goes back to the progress with Automatic, and says what that is", async () => {
  const { host, chosen, press } = await show(
    book({ hash: "a", readMark: "toRead", lastOpened: 5, progress: 0.4 }),
  );
  expect(chosen).toEqual(["To read"]);
  expect(host.textContent).toContain("Opening the book clears this mark.");
  await press("Automatic");
  expect(setReadMark).toHaveBeenCalledWith(["a"], null);
});

it("names the status that comes from progress", async () => {
  const { host } = await show(book({ lastOpened: 5, progress: 0.4 }));
  expect(host.textContent).toContain("Reading, from your progress.");
});

it("turns the heart beside the title on and off", async () => {
  const heart = (host: HTMLElement) =>
    host.querySelector<HTMLButtonElement>('button[aria-label="Favourite"]')!;
  const off = await show(book({ hash: "a" }));
  expect(heart(off.host).getAttribute("aria-pressed")).toBe("false");
  await act(async () => heart(off.host).click());
  expect(setFavourite).toHaveBeenLastCalledWith(["a"], true);
  expect(off.onChanged).toHaveBeenCalledTimes(1);

  const on = await show(book({ hash: "b", favourite: true }));
  expect(heart(on.host).getAttribute("aria-pressed")).toBe("true");
  await act(async () => heart(on.host).click());
  expect(setFavourite).toHaveBeenLastCalledWith(["b"], false);
});
