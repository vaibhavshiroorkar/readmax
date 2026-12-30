import { expect, it } from "vitest";
import { jobQueue } from "./queue";

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

it("runs jobs one after the other, a slow one first", async () => {
  const run = jobQueue();
  const seen: string[] = [];
  const slow = run(async () => {
    seen.push("slow starts");
    await wait(20);
    seen.push("slow ends");
  });
  const fast = run(() => Promise.resolve(seen.push("fast")));
  await Promise.all([slow, fast]);
  expect(seen).toEqual(["slow starts", "slow ends", "fast"]);
});

it("gives each caller its own answer, and a failed job stops no other", async () => {
  const run = jobQueue();
  const bad = run(() => Promise.reject(new Error("bad book")));
  const good = run(() => Promise.resolve("good book"));
  await expect(bad).rejects.toThrow("bad book");
  await expect(good).resolves.toBe("good book");
});
