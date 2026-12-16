// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { groupTree } from "../groupTree";
import { addPlace, type Place } from "../places";
import { book, shelf } from "../testing";
import { PlacePicker } from "./PlacePicker";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  document.body.innerHTML = "";
});

const tree = groupTree([shelf(1, "NHK"), shelf(2, "Self improvement")]);
const dune = book({ title: "Dune" });
const atomic = book({ title: "Atomic Habits" });

function show(place: Place) {
  const onDone = vi.fn();
  const host = document.createElement("div");
  document.body.append(host);
  act(() =>
    createRoot(host).render(
      <PlacePicker
        place={place}
        tree={tree}
        books={[dune, atomic]}
        leaving={false}
        onDone={onDone}
        onClose={vi.fn()}
      />,
    ),
  );
  const option = (label: string) =>
    [...document.querySelectorAll<HTMLButtonElement>(".sheet-option")].find(
      (b) => b.textContent === label,
    )!;
  const done = () =>
    [...document.querySelectorAll<HTMLButtonElement>("button")].find(
      (b) => b.textContent === "Done",
    )!;
  return { option, done, onDone };
}

// "allow to take from all library direction into these sections"
describe("From your library", () => {
  it("lists groups and books, with the place's own already ticked", () => {
    const place = { ...addPlace([], "Anime", 1)[0], groups: ["NHK"] };
    const { option } = show(place);
    expect(option("NHK").getAttribute("aria-pressed")).toBe("true");
    expect(option("Self improvement").getAttribute("aria-pressed")).toBe(
      "false",
    );
    expect(option("Dune").getAttribute("aria-pressed")).toBe("false");
  });

  it("sets what the place holds to what is ticked", () => {
    const place = { ...addPlace([], "Anime", 1)[0], groups: ["NHK"] };
    const { option, done, onDone } = show(place);
    act(() => option("NHK").click());
    act(() => option("Self improvement").click());
    act(() => option("Atomic Habits").click());
    act(() => done().click());
    expect(onDone).toHaveBeenCalledWith({
      groups: ["Self improvement"],
      books: [atomic.hash],
    });
  });
});
