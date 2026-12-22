// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadSources } from "../catalog/sources";
import { addSite, loadSites } from "./sites";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("../util/log", () => ({
  logFailure: (_t: string, e: unknown) => String(e),
}));
vi.mock("../library/mainFolder", () => ({
  loadMainFolder: async () => ({ id: 1, path: "C:\\Books" }),
}));
vi.mock("../catalog/api", () => ({
  fetchFeed: async () => ({
    title: "Start page",
    navigation: [],
    publications: [],
    hidden: 0,
  }),
}));
vi.mock("./SiteBrowser", () => ({
  SiteBrowser: ({ onClose }: { onClose: () => void }) => (
    <button onClick={onClose}>Close site</button>
  ),
}));
vi.stubGlobal("matchMedia", () => ({ matches: true }));

const { InternetView } = await import("./InternetView");

let host: HTMLElement;
let root: Root;

async function show(part?: "sites" | "catalogs") {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () =>
    root.render(
      <InternetView
        folders={[]}
        covered={false}
        onOpen={() => undefined}
        part={part}
      />,
    ),
  );
}
const button = (name: string) =>
  [...host.querySelectorAll("button")].find(
    (b) => (b.getAttribute("aria-label") ?? b.textContent) === name,
  );
const click = (name: string) =>
  act(async () => {
    const b = button(name);
    if (!b) throw new Error(`No button "${name}" in: ${host.textContent}`);
    b.click();
  });
const rows = () =>
  [...host.querySelectorAll(".catalog-source .catalog-row")].map(
    (r) => r.textContent,
  );
function type(label: string, text: string) {
  const input = [...host.querySelectorAll("label")]
    .find((l) => l.textContent === label)!
    .querySelector("input")!;
  act(() => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )!.set!.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  return input.form!;
}

beforeEach(() => localStorage.clear());
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
});

describe("Internet", () => {
  it("switches between websites and catalogs and remembers the part", async () => {
    addSite(localStorage, "https://a.example/", "A");
    await show();
    expect(button("Websites")?.getAttribute("aria-pressed")).toBe("true");
    expect(rows()).toEqual(["Aa.example"]);
    await click("Catalogs");
    expect(rows()[0]).toContain("Project Gutenberg");
    act(() => root.unmount());
    await show();
    expect(button("Catalogs")?.getAttribute("aria-pressed")).toBe("true");
  });

  it("opens on the part it is asked for", async () => {
    addSite(localStorage, "https://a.example/", "A");
    await show("catalogs");
    expect(button("Catalogs")?.getAttribute("aria-pressed")).toBe("true");
  });

  it("shows the host once for a site without a name of its own", async () => {
    addSite(localStorage, "https://a.example/", "");
    await show("sites");
    expect(rows()).toEqual(["a.example"]);
  });

  it("hides the switch while a site or a feed is open", async () => {
    addSite(localStorage, "https://a.example/", "A");
    await show("sites");
    await act(async () =>
      host.querySelector<HTMLElement>(".catalog-row")!.click(),
    );
    expect(button("Catalogs")).toBeUndefined();
    await click("Close site");
    await click("Catalogs");
    await act(async () =>
      host.querySelector<HTMLElement>(".catalog-row")!.click(),
    );
    expect(host.textContent).toContain("Start page");
    expect(button("Websites")).toBeUndefined();
    await click("Back to Catalogs");
    expect(button("Websites")).toBeDefined();
  });

  it("adds a website in a sheet, and says what is wrong with a link", async () => {
    await show("sites");
    await click("Add a website");
    let form = type("Link", "file:///C:/x");
    act(() => form.requestSubmit());
    expect(host.querySelector('[role="alert"]')?.textContent).toMatch(/link/);
    form = type("Link", "books.example");
    await act(async () => form.requestSubmit());
    expect(loadSites().map((s) => s.url)).toEqual(["https://books.example/"]);
    expect(rows()).toEqual(["books.example"]);
  });

  it("renames and removes a website from its menu", async () => {
    addSite(localStorage, "https://a.example/", "A");
    await show("sites");
    await click("Options for A");
    await click("Rename");
    const form = type("Name", "Books");
    await act(async () => form.requestSubmit());
    expect(loadSites()[0].title).toBe("Books");
    await click("Options for Books");
    await click("Remove");
    expect(loadSites()).toEqual([]);
  });

  it("offers no Rename for a built-in catalog", async () => {
    await show("catalogs");
    await click("Options for Project Gutenberg");
    expect(button("Rename")).toBeUndefined();
    await click("Remove");
    expect(loadSources().map((s) => s.id)).toEqual(["archive"]);
    await click("Show Project Gutenberg again");
    expect(loadSources()).toHaveLength(2);
  });
});
