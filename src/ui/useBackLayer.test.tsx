// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const phone = vi.hoisted(() => ({ back: () => undefined as unknown }));
vi.mock("./platform", () => ({ isAndroid: true }));
vi.mock("@tauri-apps/api/app", () => ({
  onBackButtonPress: async (press: () => unknown) => {
    phone.back = press;
    return { unregister: async () => undefined };
  },
}));
vi.mock("../util/log", () => ({ logFailure: String }));

const { useBackLayer } = await import("./useBackLayer");

let root: Root;
afterEach(() => act(() => root.unmount()));

// No StrictMode, as in a release build: StrictMode runs a new child's
// effects a second time, after its parent's, which hides the wrong order.
describe("Back when a page and what is open in it appear at once", () => {
  it("closes what is open in the page first", () => {
    const pressed: string[] = [];
    function Site() {
      useBackLayer(true, () => pressed.push("site"));
      return null;
    }
    function Library({ internet }: { internet: boolean }) {
      useBackLayer(internet, () => pressed.push("page"), { page: true });
      return internet ? <Site /> : null;
    }
    root = createRoot(document.createElement("div"));
    act(() => root.render(<Library internet={false} />));
    act(() => root.render(<Library internet />));
    phone.back();
    expect(pressed).toEqual(["site"]);
  });
});
