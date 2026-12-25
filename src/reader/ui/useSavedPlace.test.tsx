// @vitest-environment jsdom
import { act, useLayoutEffect } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { FoliateView, RelocateDetail } from "../engine/foliate";
import { useSavedPlace } from "./useSavedPlace";

const saved = vi.hoisted(() => [] as string[]);
vi.mock("../../library/books", () => ({
  savePosition: async (_hash: string, place: { cfi: string }) => {
    saved.push(place.cfi);
  },
}));
vi.mock("../../sync/sync", () => ({ flushSync: vi.fn(), syncSoon: vi.fn() }));
vi.mock("../../util/log", () => ({ logFailure: vi.fn() }));
(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const at = (cfi: string): RelocateDetail => ({ cfi, fraction: 0.1 });
const view = { isFixedLayout: false } as FoliateView;
let hook: ReturnType<typeof useSavedPlace>;

function Host() {
  const place = useSavedPlace("h1", view);
  useLayoutEffect(() => {
    hook = place;
  });
  return null;
}

beforeEach(async () => {
  vi.useFakeTimers();
  saved.length = 0;
  await act(async () =>
    createRoot(document.createElement("div")).render(<Host />),
  );
});
afterEach(() => vi.useRealTimers());

const run = (step: () => void) => act(async () => step());

it("corrects the place of a jump once the chapter's font has loaded", async () => {
  await run(() => hook.savePlace(at("before the font")));
  vi.advanceTimersByTime(100);
  await run(() => hook.settlePlace(at("on screen")));
  await run(() => hook.settlePlace(at("on screen")));
  expect(saved).toEqual(["before the font", "on screen"]);
});

it("saves nothing for a new layout that no move of the reader caused", async () => {
  // Opening a book, or turning the phone later: another device may be ahead.
  await run(() => hook.settlePlace(at("opened")));
  await run(() => hook.savePlace(at("turned a page")));
  vi.advanceTimersByTime(60_000);
  await run(() => hook.settlePlace(at("phone turned")));
  expect(saved).toEqual(["turned a page"]);
});
