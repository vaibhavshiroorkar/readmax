// @vitest-environment jsdom
import { act, createRef } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FoliateView } from "../engine/foliate";
import { ReaderStage } from "./ReaderStage";
import type { Load } from "./useBookFile";

// foliate-js does not run in jsdom; the fake view reports ready on demand.
let ready: (() => void) | null = null;
vi.mock("./ReaderView", () => ({
  ReaderView: ({ onReady }: { onReady?: (v: FoliateView) => void }) => {
    ready = () => onReady?.({} as FoliateView);
    return <div className="reader-view" />;
  },
}));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  document.body.innerHTML = "";
  ready = null;
});

const loaded: Load = {
  kind: "ready",
  file: new File([], "book.epub"),
  start: null,
  jump: null,
};

function show(load: Load, onReady = vi.fn()) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const render = (l: Load) =>
    act(() =>
      root.render(
        <ReaderStage
          load={l}
          stageRef={createRef()}
          onTap={() => undefined}
          onReady={onReady}
        />,
      ),
    );
  render(load);
  return { render, onReady };
}

const stage = () => document.querySelector(".reader-stage")!;

describe("ReaderStage", () => {
  // Seen in a screen recording on the emulator: "Opening..." went away, the
  // page area stayed blank for 0.2 s, then the text popped in.
  it("keeps the page hidden behind the wait until the first page is laid out", () => {
    const { render, onReady } = show({ kind: "loading" });
    expect(stage().classList.contains("opening")).toBe(true);
    expect(stage().textContent).toContain("Opening...");

    render(loaded);
    expect(stage().querySelector(".reader-view")).not.toBeNull();
    expect(stage().classList.contains("opening")).toBe(true);
    expect(stage().textContent).toContain("Opening...");

    act(() => ready!());
    expect(stage().classList.contains("opening")).toBe(false);
    expect(stage().textContent).not.toContain("Opening...");
    expect(onReady).toHaveBeenCalledTimes(1);
  });
});
