// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { newBookmark, type Mark } from "../marks/marks";
import { ContentsSheet } from "./ContentsSheet";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;
Element.prototype.scrollIntoView = () => {};
afterEach(() => {
  document.body.innerHTML = "";
});

function render(bookmarks: Mark[]) {
  const on = { place: vi.fn(), remove: vi.fn() };
  const host = document.createElement("div");
  document.body.append(host);
  act(() =>
    createRoot(host).render(
      <ContentsSheet
        toc={[{ label: "Chapter 1", href: "c1" }]}
        currentHref="c1"
        onSelect={() => {}}
        bookmarks={bookmarks}
        onSelectPlace={on.place}
        onRemoveBookmark={on.remove}
        onClose={() => {}}
      />,
    ),
  );
  const click = (selector: string) =>
    act(() => host.querySelector<HTMLElement>(selector)!.click());
  return { host, on, click };
}

it("opens on the contents, with the bookmarks one tab away", () => {
  const place = { kind: "page" as const, index: 11, total: 40, fraction: 0.3 };
  const mark = newBookmark("h", place, null, null, 1);
  const { host, on, click } = render([mark]);
  expect(host.textContent).toContain("Chapter 1");
  expect(host.textContent).not.toContain("Page 12");
  click(".seg button:last-child");
  expect(host.querySelector(".mark-go")?.textContent).toBe("Page 1230%");
  click(".mark-go");
  expect(on.place).toHaveBeenCalledWith(place);
  click(".mark-row .reader-icon-btn");
  expect(on.remove).toHaveBeenCalledWith(mark);
});

it("says how to add one when there are none", () => {
  const { host, click } = render([]);
  click(".seg button:last-child");
  expect(host.textContent).toContain("No bookmarks in this book yet");
});
