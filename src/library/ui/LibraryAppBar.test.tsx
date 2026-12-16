// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LibraryAppBar } from "./LibraryAppBar";
import type { LibraryView } from "./useLibraryView";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  document.body.innerHTML = "";
});

function show(path?: string) {
  const host = document.createElement("div");
  document.body.append(host);
  const lv = {
    view: { kind: "all" },
    setView: vi.fn(),
    title: "Library",
  } as unknown as LibraryView;
  act(() => {
    createRoot(host).render(
      <LibraryAppBar
        lv={lv}
        onMenu={vi.fn()}
        path={path ? <nav className="group-path">{path}</nav> : undefined}
      />,
    );
  });
  return host.querySelector("header")!;
}

describe("the library app bar", () => {
  it("shows the title at the top level", () => {
    expect(show().querySelector("h1")?.textContent).toBe("Library");
  });

  // The user (2026-12-16): "don't make things shift like it does going
  // inside a tile". The path used to be a row of its own under the bar,
  // which pushed the page down; it now takes the title's place.
  it("shows the group path in the bar, in place of the title", () => {
    const bar = show("Library > Fiction");
    expect(bar.querySelector(".group-path")?.textContent).toBe(
      "Library > Fiction",
    );
    expect(bar.querySelector("h1")).toBeNull();
  });
});
