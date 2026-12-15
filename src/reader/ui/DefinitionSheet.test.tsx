// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DefinitionSheet } from "./DefinitionSheet";

let answer: (value: unknown) => void = () => undefined;
vi.mock("@tauri-apps/api/core", () => ({
  invoke: () => new Promise((resolve) => (answer = resolve)),
}));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  document.body.innerHTML = "";
  vi.useRealTimers();
});

function show() {
  const host = document.createElement("div");
  document.body.append(host);
  act(() =>
    createRoot(host).render(
      <DefinitionSheet word="mouse" onClose={() => undefined} />,
    ),
  );
}

const layer = () => document.querySelector(".sheet-layer")!;

describe("DefinitionSheet", () => {
  // Seen on the emulator: the sheet slid up small with "Looking it up...",
  // then jumped to full height when the meaning arrived 0.4 s later.
  it("slides up once the meaning is there, at its full height", async () => {
    show();
    expect(layer().classList.contains("waiting")).toBe(true);
    await act(async () =>
      answer({
        word: "mouse",
        entries: [
          {
            lemma: "mouse",
            pos: "noun",
            senses: [{ definition: "a rodent", example: null }],
          },
        ],
      }),
    );
    expect(layer().classList.contains("waiting")).toBe(false);
    expect(layer().textContent).toContain("a rodent");
  });

  it("shows itself while a slow first lookup builds the index", () => {
    vi.useFakeTimers();
    show();
    act(() => vi.advanceTimersByTime(450));
    expect(layer().classList.contains("waiting")).toBe(false);
    expect(layer().textContent).toContain("Preparing the dictionary");
  });
});
