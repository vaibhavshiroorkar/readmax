// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, type ReaderSettings } from "../settings/settings";
import { ThemeControls } from "./ReaderSheets";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

/** Renders the controls, clicks the e-ink button `label`, returns the result. */
function toggleEink(start: ReaderSettings, label: "On" | "Off") {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  let changed: ReaderSettings = start;
  act(() =>
    root.render(
      <ThemeControls settings={start} onChange={(s) => (changed = s)} />,
    ),
  );
  const button = [...host.querySelectorAll(".seg button")].find(
    (b) => b.textContent === label,
  ) as HTMLButtonElement;
  act(() => button.click());
  act(() => root.unmount());
  host.remove();
  return changed;
}

describe("E-ink screen toggle", () => {
  const mine: ReaderSettings = {
    ...DEFAULT_SETTINGS,
    theme: "dark",
    fontSize: 130,
    animate: false,
  };

  it("turns e-ink on and changes nothing else", () => {
    expect(toggleEink(mine, "On")).toEqual({ ...mine, eink: true });
  });

  it("turns e-ink off back to exactly what was there", () => {
    const on = toggleEink(mine, "On");
    expect(toggleEink(on, "Off")).toEqual(mine);
  });
});
