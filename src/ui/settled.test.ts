// @vitest-environment jsdom
import { expect, it } from "vitest";
import { settled } from "./settled";

// Found in the browser: a timer as long as the entrance fired while the sheet
// still moved, so Google was placed too low.
it("waits until the element's animations end, even a cancelled one", async () => {
  let finish = () => undefined as void;
  const running = new Promise<void>((resolve) => (finish = () => resolve()));
  const cancelled = Promise.reject(new Error("AbortError"));
  cancelled.catch(() => undefined);
  const el = document.createElement("div");
  el.getAnimations = () =>
    [{ finished: running }, { finished: cancelled }] as unknown as Animation[];
  let done = false;
  const waiting = settled(el).then(() => (done = true));
  await new Promise((r) => setTimeout(r, 50));
  expect(done).toBe(false);
  finish();
  await waiting;
  expect(done).toBe(true);
});
