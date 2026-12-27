// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, type ReaderSettings } from "../settings/settings";
import { ThemeControls } from "./ReaderSheets";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

/** Renders the controls, clicks the button `label` (inside the
 *  group named `group`, if given), returns the result. */
function click(start: ReaderSettings, label: string, group?: string) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  let changed: ReaderSettings = start;
  act(() =>
    root.render(
      <ThemeControls settings={start} onChange={(s) => (changed = s)} />,
    ),
  );
  const inside = group ? `[aria-label="${group}"] button` : "button";
  const button = [...host.querySelectorAll(inside)].find(
    (b) => b.textContent?.replace("Aa", "") === label,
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
    expect(click(mine, "E-ink screen")).toEqual({ ...mine, eink: true });
  });

  it("turns e-ink off back to exactly what was there", () => {
    const on = click(mine, "E-ink screen");
    expect(click(on, "E-ink screen")).toEqual(mine);
  });

  it("keeps the themes that follow the system, on and off", () => {
    const following: ReaderSettings = {
      ...mine,
      systemTheme: { on: true, light: "sepia", dark: "black" },
    };
    const on = click(following, "E-ink screen");
    expect(on).toEqual({ ...following, eink: true });
    expect(click(on, "E-ink screen")).toEqual(following);
  });
});

describe("Like the system", () => {
  const following: ReaderSettings = {
    ...DEFAULT_SETTINGS,
    theme: "dark",
    systemTheme: { on: true, light: "light", dark: "dark" },
  };

  it("starts following from the present theme", () => {
    const next = click(
      { ...DEFAULT_SETTINGS, theme: "dark" },
      "Like the system",
    );
    expect(next).toEqual(following);
  });

  it("picks a theme for each side without touching the one theme", () => {
    expect(click(following, "Sepia", "Light mode")).toEqual({
      ...following,
      systemTheme: { on: true, light: "sepia", dark: "dark" },
    });
    expect(click(following, "Black", "Dark mode")).toEqual({
      ...following,
      systemTheme: { on: true, light: "light", dark: "black" },
    });
  });
});
