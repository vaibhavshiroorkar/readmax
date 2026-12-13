// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { Sheet } from "./Sheet";

// React warns about act() outside a test environment it knows.
(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  document.body.innerHTML = "";
});

function show(children: React.ReactNode) {
  const host = document.createElement("div");
  document.body.append(host);
  act(() => {
    createRoot(host).render(
      <Sheet title="Test" onClose={() => undefined}>
        {children}
      </Sheet>,
    );
  });
}

describe("Sheet", () => {
  it("takes focus, so Escape and the keyboard reach it", () => {
    show(<p>Text</p>);
    expect(document.activeElement?.getAttribute("role")).toBe("dialog");
  });

  // Found on the emulator (0.4.16 work): the rename field lost its focus to
  // the panel, so typed text went nowhere.
  it("leaves the focus on a field inside it", () => {
    show(<input autoFocus aria-label="Name" />);
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Name");
  });
});
