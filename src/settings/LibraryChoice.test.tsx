// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Question } from "../sync/switchAccount";
import { LibraryChoice } from "./LibraryChoice";

let root: Root;
let host: HTMLElement;
const onAnswer = vi.fn();
const question: Question = {
  email: "new@x.com",
  here: 212,
  there: 140,
  both: 35,
  devices: 2,
  choices: ["combine", "mine", "theirs"],
};
const show = (patch: Partial<Question> = {}) =>
  act(() =>
    root.render(
      createElement(LibraryChoice, {
        question: { ...question, ...patch },
        onAnswer,
      }),
    ),
  );
const press = (name: string) =>
  act(() =>
    [...host.querySelectorAll("button")]
      .find((b) => b.textContent === name)!
      .click(),
  );
const radios = () => [...host.querySelectorAll<HTMLInputElement>("input")];

beforeEach(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  onAnswer.mockClear();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

it("says what each choice does to the other side, and deletes nothing", () => {
  show();
  const text = host.textContent!;
  expect(text).toContain("Which library do you want to use?");
  expect(text).toContain("140 books, from 2 devices");
  expect(text).toContain("Its other 105 books stay there");
  expect(text).toContain("Your other 177 books stay on this device");
  expect(text).toContain("Nothing is deleted on either side.");
});

it("recommends Combine, and answers with the one picked", () => {
  show();
  expect(radios().map((r) => r.checked)).toEqual([true, false, false]);
  act(() => radios()[2].click());
  press("Continue");
  expect(onAnswer).toHaveBeenCalledExactlyOnceWith("theirs");
});

it("answers nothing for Cancel", () => {
  show();
  press("Cancel");
  expect(onAnswer).toHaveBeenCalledExactlyOnceWith(null);
});

it("says why there is only one choice", () => {
  show({ choices: ["theirs"] });
  expect(radios()).toHaveLength(1);
  expect(host.textContent).toContain("set to Get only in new@x.com");
  show({ choices: ["mine"] });
  expect(host.textContent).toContain("set to Send only in new@x.com");
});

it("counts one book as one book", () => {
  show({ here: 1, there: 2, both: 1, devices: 1 });
  expect(host.textContent).toContain("2 books, from 1 device");
  expect(host.textContent).toContain("Its other book stays there");
  expect(host.textContent).not.toContain("0 books");
});
