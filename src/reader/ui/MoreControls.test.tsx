// @vitest-environment jsdom
// Every reader option can be reached with a book open: the common ones in a
// sheet, the rest under its More.
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, type ReaderSettings } from "../settings/settings";
import { LayoutSheet, ThemeSheet } from "./ReaderSheets";
import { TextSheet } from "./TextControls";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
let changed: ReaderSettings | null;
const base = {
  settings: DEFAULT_SETTINGS,
  onChange: (s: ReaderSettings) => (changed = s),
  onClose: () => {},
};

function screenIs(wide: boolean) {
  window.matchMedia = () => ({ matches: wide }) as MediaQueryList;
}

function show(node: ReactNode) {
  act(() => root.render(node));
  return host.querySelector(".sheet")!.textContent!;
}

function press(label: string, within: ParentNode = host) {
  const button = [...within.querySelectorAll("button")].find((b) =>
    b.textContent?.startsWith(label),
  );
  act(() => button!.click());
}

beforeEach(() => {
  screenIs(false);
  changed = null;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("the Text sheet", () => {
  it("has the rare text options under More, closed at first", () => {
    show(<TextSheet {...base} userFonts={[]} onFontsChange={() => {}} />);
    const more = host.querySelector("details")!;
    expect(more.open).toBe(false);
    for (const option of [
      "Hyphenation",
      "Text weight",
      "First line indent",
      "Paragraph space",
      "Word spacing",
      "Letter spacing",
    ])
      expect(more.textContent).toContain(option);
    press("Medium", more);
    expect(changed).toEqual({ ...DEFAULT_SETTINGS, fontWeight: 500 });
  });
});

describe("the Layout sheet", () => {
  it("has taps, animation and the status line under More", () => {
    show(<LayoutSheet {...base} fixedLayout={false} />);
    const more = host.querySelector("details")!;
    for (const option of [
      "Taps on the page",
      "Page turn animation",
      "Chapter",
      "Time left in the chapter",
      "Clock",
    ])
      expect(more.textContent).toContain(option);
    press("Both forward", more);
    expect(changed).toEqual({ ...DEFAULT_SETTINGS, tapZones: "forward" });
  });

  it("leaves out what a PDF or comic does not show", () => {
    screenIs(true);
    const text = show(<LayoutSheet {...base} fixedLayout />);
    expect(text).toContain("Clock");
    expect(text).not.toContain("Time left in the chapter");
    expect(text).not.toContain("Columns");
  });

  it("offers columns only where two fit, and only in Pages", () => {
    expect(show(<LayoutSheet {...base} fixedLayout={false} />)).not.toContain(
      "Columns",
    );
    screenIs(true);
    expect(show(<LayoutSheet {...base} fixedLayout={false} />)).toContain(
      "Columns",
    );
    press("One");
    expect(changed).toEqual({ ...DEFAULT_SETTINGS, columns: "one" });
    const scrolled = { ...DEFAULT_SETTINGS, flow: "scrolled" } as const;
    expect(
      show(<LayoutSheet {...base} settings={scrolled} fixedLayout={false} />),
    ).not.toContain("Columns");
  });
});

describe("the Theme sheet", () => {
  it("offers dark pages for a PDF only", () => {
    expect(show(<ThemeSheet {...base} format="epub" />)).not.toContain(
      "Dark PDF pages",
    );
    expect(show(<ThemeSheet {...base} format="cbz" />)).not.toContain(
      "Dark PDF pages",
    );
    expect(show(<ThemeSheet {...base} format="pdf" />)).toContain(
      "Dark PDF pages",
    );
    press("Dark PDF pages");
    expect(changed).toEqual({ ...DEFAULT_SETTINGS, darkPages: true });
  });
});
