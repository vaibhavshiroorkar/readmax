// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { LayerHistory } from "./history";

const settle = () => new Promise((done) => setTimeout(done, 60));

/** Layers as useBackLayer keeps them: Back closes the newest. */
function page() {
  const open: string[] = [];
  const layers = new LayerHistory(() => {
    if (open.pop()) layers.closed();
  });
  return {
    open,
    layers,
    show(name: string) {
      open.push(name);
      layers.opened();
    },
    hide() {
      open.pop();
      layers.closed();
    },
  };
}

let used: LayerHistory[] = [];
afterEach(() => {
  used.forEach((l) => l.stop());
  used = [];
});
function start() {
  const p = page();
  used.push(p.layers);
  return p;
}

it("closes the newest layer first on Back", async () => {
  const p = start();
  p.show("book");
  p.show("settings");
  await settle();
  history.back();
  await settle();
  expect(p.open).toEqual(["book"]);
  history.back();
  await settle();
  expect(p.open).toEqual([]);
});

it("takes its entries back when a layer closes by itself", async () => {
  const before = history.state as unknown;
  const p = start();
  p.show("sheet");
  await settle();
  p.hide();
  await settle();
  expect(history.state).toEqual(before);
});

it("does not lose a sheet that follows another at once", async () => {
  const p = start();
  p.show("sheet");
  await settle();
  p.hide();
  p.show("next sheet");
  await settle();
  expect(p.open).toEqual(["next sheet"]);
  history.back();
  await settle();
  expect(p.open).toEqual([]);
});

it("needs no new entry when Back goes up one step inside a page", async () => {
  // Chrome's Back skips an entry that a page adds without a tap.
  let steps = 3;
  const layers: LayerHistory = new LayerHistory(() => {
    layers.closed(steps);
    steps -= 1;
    layers.opened(steps);
  });
  used.push(layers);
  layers.opened(steps);
  await settle();
  const push = vi.spyOn(history, "pushState");
  history.back();
  await settle();
  history.back();
  await settle();
  expect(steps).toBe(1);
  expect(push).not.toHaveBeenCalled();
});

it("leaves the scroll position alone", () => {
  Object.assign(history, { scrollRestoration: "auto" });
  start();
  expect(history.scrollRestoration).toBe("manual");
});

it("clears what a reload left behind", async () => {
  history.pushState({ readmaxLayers: 1 }, "");
  used.push(new LayerHistory(() => {}, 0));
  await vi.waitFor(() =>
    expect(history.state ?? {}).not.toHaveProperty("readmaxLayers"),
  );
});
