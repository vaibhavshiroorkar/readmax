// @vitest-environment jsdom
import { act, useRef } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useCoverSrc } from "./covers";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const files = new Map<string, Blob>();
const asked: string[] = [];
vi.mock("./session", () => ({
  session: {
    call: (_: string, { path }: { path: string }) => {
      asked.push(path);
      return Promise.resolve(files.get(path) ?? null);
    },
  },
}));

/** Tells the page that the tile on it came near the screen. */
let comeNear: () => void;
const live = new Set<string>();

beforeEach(() => {
  files.clear();
  asked.length = 0;
  live.clear();
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(seen: (e: { isIntersecting: boolean }[]) => void) {
        comeNear = () => seen([{ isIntersecting: true }]);
      }
      observe() {}
      disconnect() {}
    },
  );
  let made = 0;
  URL.createObjectURL = () => {
    const address = `blob:${++made}`;
    live.add(address);
    return address;
  };
  URL.revokeObjectURL = (address) => void live.delete(address);
});
afterEach(() => vi.unstubAllGlobals());

function Tile({ url }: { url: string | null }) {
  const image = useRef<HTMLImageElement>(null);
  const src = useCoverSrc(url, image);
  return url ? <img ref={image} src={src} /> : null;
}

function mount() {
  const host = document.createElement("div");
  const root = createRoot(host);
  return {
    show: (url: string | null) =>
      act(async () => root.render(<Tile url={url} />)),
    near: () => act(async () => comeNear()),
    end: () => act(async () => root.unmount()),
    src: () => host.querySelector("img")?.getAttribute("src") ?? null,
  };
}

it("reads a cover once its tile is near the screen, and gives it back", async () => {
  files.set("a.png", new Blob(["a"]));
  const tile = mount();
  await tile.show("a.png?1");
  expect(asked).toEqual([]);
  await tile.near();
  expect(asked).toEqual(["a.png"]);
  expect(live).toContain(tile.src());
  await tile.end();
  expect(live.size).toBe(0);
});

it("gives a lost cover an address that fails, so the made cover shows", async () => {
  const tile = mount();
  await tile.show("gone.png?1");
  await tile.near();
  expect(tile.src()).toBe("data:,");
});

it("never shows the address of the cover before", async () => {
  files.set("a.png", new Blob(["a"]));
  const tile = mount();
  await tile.show("a.png?1");
  await tile.near();
  await tile.show(null);
  await tile.show("a.png?2");
  expect(tile.src()).toBeNull();
  await tile.near();
  expect(live).toContain(tile.src());
});
