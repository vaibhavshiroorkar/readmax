// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useSnackbar } from "../../ui/Snackbar";
import { ADD_OFFER, useAddOffer } from "./useAddOffer";

vi.mock("../../library/incoming", () => ({
  keepIncoming: vi.fn(() => Promise.resolve("copied")),
  keptText: () => "Added to your library.",
}));
vi.mock("../../sync/books/bookSync", () => ({ bookSyncSoon: vi.fn() }));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  document.body.innerHTML = "";
});

function Host({ offer }: { offer: number }) {
  const snack = useSnackbar();
  useAddOffer(snack, "h1", offer);
  return <div>{snack.element}</div>;
}

function render(offer: number) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  act(() => root.render(<Host offer={offer} />));
  return {
    host,
    rerender: (next: number) => act(() => root.render(<Host offer={next} />)),
  };
}

const text = (host: HTMLElement) =>
  host.querySelector(".snackbar-text")?.textContent ?? null;
const click = (host: HTMLElement, label: string) =>
  act(() =>
    [...host.querySelectorAll("button")]
      .find(
        (b) =>
          b.textContent === label || b.getAttribute("aria-label") === label,
      )
      ?.click(),
  );

describe("useAddOffer", () => {
  it("offers nothing for a book from the library", () => {
    expect(text(render(0).host)).toBeNull();
  });

  it("offers Add to library and says what it did", async () => {
    const { host } = render(1);
    expect(text(host)).toBe(ADD_OFFER);
    click(host, "Add to library");
    await act(() => Promise.resolve());
    expect(text(host)).toBe("Added to your library.");
  });

  it("offers again when the open book comes in again", () => {
    const { host, rerender } = render(1);
    click(host, "Dismiss");
    expect(text(host)).toBeNull();
    rerender(1);
    expect(text(host)).toBeNull();
    rerender(2);
    expect(text(host)).toBe(ADD_OFFER);
  });
});
