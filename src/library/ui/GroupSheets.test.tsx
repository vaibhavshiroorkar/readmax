// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { findGroup, groupTree } from "../groupTree";
import { shelf } from "../testing";
import { RenameGroupSheet } from "./GroupSheets";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  document.body.innerHTML = "";
});

function show(path: string) {
  const host = document.createElement("div");
  document.body.append(host);
  const node = findGroup(groupTree([shelf(1, "Fiction/Fantasy")]), path)!;
  const onRename = vi.fn();
  act(() => {
    createRoot(host).render(
      <RenameGroupSheet
        node={node}
        leaving={false}
        onRename={onRename}
        onClose={() => undefined}
      />,
    );
  });
  const input = document.querySelector<HTMLInputElement>("input")!;
  const type = (value: string) => {
    const set = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )!.set!;
    act(() => {
      set.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  };
  const submit = () =>
    act(() => {
      document
        .querySelector("form")!
        .dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true }),
        );
    });
  return { input, type, submit, onRename };
}

describe("renaming a group", () => {
  // The user (2026-12-14): rename, not "rename or move". Moving is a drag.
  it("edits the last level only and keeps the group where it is", () => {
    const { input, type, submit, onRename } = show("Fiction/Fantasy");
    expect(input.value).toBe("Fantasy");
    type("Epic ");
    submit();
    expect(onRename).toHaveBeenCalledWith("Fiction/Epic");
  });

  it("drops a typed slash, so a rename cannot move the group", () => {
    const { input, type } = show("Fiction");
    type("Books/Fiction");
    expect(input.value).toBe("BooksFiction");
  });
});
