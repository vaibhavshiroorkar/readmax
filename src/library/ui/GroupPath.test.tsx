// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { findGroup, groupTree } from "../groupTree";
import { shelf } from "../testing";
import { GroupPath } from "./GroupPath";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  document.body.innerHTML = "";
});

const tree = groupTree([shelf(1, "Fiction"), shelf(2, "Fiction/Fantasy")]);

function show(path: string | null) {
  const host = document.createElement("div");
  document.body.append(host);
  const calls = { all: vi.fn(), open: vi.fn() };
  act(() => {
    createRoot(host).render(
      <GroupPath
        current={path ? findGroup(tree, path) : null}
        onAll={calls.all}
        onOpen={calls.open}
      />,
    );
  });
  const crumbs = [...host.querySelectorAll<HTMLButtonElement>(".group-crumb")];
  return { host, crumbs, calls };
}

describe("the group path", () => {
  it("shows each level and opens the one tapped", () => {
    const { crumbs, calls } = show("Fiction/Fantasy");
    expect(crumbs.map((c) => c.textContent)).toEqual([
      "Library",
      "Fiction",
      "Fantasy",
    ]);
    act(() => crumbs[1].click());
    expect(calls.open).toHaveBeenCalledWith("Fiction");
    act(() => crumbs[0].click());
    expect(calls.all).toHaveBeenCalled();
  });

  it("makes parent levels drop targets, not the open one", () => {
    const { crumbs } = show("Fiction/Fantasy");
    expect(crumbs.map((c) => c.dataset.group ?? null)).toEqual([
      null,
      "Fiction",
      null,
    ]);
  });
});

describe("the group path at the top level", () => {
  it("shows nothing, since the title already says Library", () => {
    expect(show(null).host.innerHTML).toBe("");
  });
});

describe("the group path actions", () => {
  // The user asked (2026-12-14) for New group in the + menu and no options
  // button; group actions are on holding a tile.
  it("has no buttons besides the levels", () => {
    const { host, crumbs } = show("Fiction/Fantasy");
    expect(host.querySelectorAll("button")).toHaveLength(crumbs.length);
  });
});

describe("the group path inside a place", () => {
  it("starts at the place and leaves out the levels above its group", () => {
    const host = document.createElement("div");
    document.body.append(host);
    const toPlace = vi.fn();
    act(() => {
      createRoot(host).render(
        <GroupPath
          current={findGroup(tree, "Fiction/Fantasy")}
          root={{ label: "Reading now", skip: 1 }}
          onAll={toPlace}
          onOpen={vi.fn()}
        />,
      );
    });
    const crumbs = [
      ...host.querySelectorAll<HTMLButtonElement>(".group-crumb"),
    ];
    expect(crumbs.map((c) => c.textContent)).toEqual([
      "Reading now",
      "Fantasy",
    ]);
    act(() => crumbs[0].click());
    expect(toPlace).toHaveBeenCalled();
  });
});
