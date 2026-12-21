// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { FootnoteSheet } from "./FootnoteSheet";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  document.body.innerHTML = "";
});

it("shows the note and offers its full place", () => {
  const onGo = vi.fn();
  const host = document.createElement("div");
  document.body.append(host);
  act(() =>
    createRoot(host).render(
      <FootnoteSheet
        text={"First.\nSecond."}
        fontSize={100}
        lineHeight={1.5}
        onGo={onGo}
        onClose={() => undefined}
      />,
    ),
  );
  expect(document.body.textContent).toContain("First.\nSecond.");
  const go = [...document.querySelectorAll("button")].find(
    (b) => b.textContent === "Go to note",
  );
  act(() => go!.click());
  expect(onGo).toHaveBeenCalledOnce();
});
