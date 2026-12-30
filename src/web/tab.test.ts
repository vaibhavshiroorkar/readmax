import { afterEach, expect, it, vi } from "vitest";
import { LibraryTab } from "./tab";

vi.mock("@tauri-apps/plugin-log", () => ({
  error: () => Promise.resolve(),
  info: () => Promise.resolve(),
}));

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const nothing = () => Promise.resolve();

let tabs: LibraryTab[] = [];
let test = 0;

/** A tab of the test at hand: each test has a library of its own. */
function tab(onAsked: () => Promise<void> = nothing, patience = 1000) {
  const t = new LibraryTab(onAsked, `readmax-test-${test}`, patience);
  tabs.push(t);
  return t;
}

afterEach(() => {
  tabs.forEach((t) => t.close());
  tabs = [];
  test += 1;
});

it("tells a second tab that the library is open elsewhere", async () => {
  expect(await tab().hold()).toBe("held");
  expect(await tab().hold()).toBe("elsewhere");
});

it("waits until the first tab has saved before it takes over", async () => {
  const seen: string[] = [];
  const first = tab(async () => {
    await wait(30);
    seen.push("first saved");
  });
  await first.hold();
  await tab().takeOver();
  seen.push("second has it");
  expect(seen).toEqual(["first saved", "second has it"]);
});

it("lets the library go back to the first tab", async () => {
  let secondAsked = 0;
  const first = tab();
  await first.hold();
  const second = tab(() => Promise.resolve(void (secondAsked += 1)));
  await second.takeOver();
  await first.takeOver();
  expect(secondAsked).toBe(1);
  expect(await second.hold()).toBe("elsewhere");
});

it("keeps the library when the first tab cannot save", async () => {
  const first = tab(() => Promise.reject(new Error("disk full")));
  await first.hold();
  const second = tab(nothing, 50);
  await expect(second.takeOver()).rejects.toThrow("Close the other tab");
  expect(await second.hold()).toBe("elsewhere");
});

it("frees the library when its tab closes", async () => {
  const first = tab();
  await first.hold();
  first.close();
  await wait(10);
  expect(await tab().hold()).toBe("held");
});
