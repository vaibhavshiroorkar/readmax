// @vitest-environment jsdom
/// <reference lib="dom" />
import * as CFI from "foliate-js/epubcfi.js";
import { describe, expect, it } from "vitest";
import { chapterText } from "../text/chapterText";
import { joinLines, LINE, LINES } from "./brokenLines";

const CSS = `.t { text-align: left; text-indent: 0 }
  .in { text-align: left; text-indent: 16px }
  .c { text-align: center } .r { text-align: right }`;

/** Made-up prose: sentences of many lengths, with names and commas. */
function prose(seed: number, words: number): string {
  const pool =
    "the harbour lamp was lit before evening and nobody on the quay could say who had climbed the narrow stairs while a grey cat slept beside warm nets because rain had kept most boats at home though Marten still walked out to count them every single night".split(
      " ",
    );
  const out: string[] = [];
  let start = true;
  for (let i = 0; i < words; i++) {
    let w = pool[(i * 7 + seed * 13 + ((i * i) % 11)) % pool.length];
    if (start) w = w[0].toUpperCase() + w.slice(1);
    start = i === words - 1 || (i + seed) % 13 === 12;
    out.push(start ? `${w}.` : i % 17 === 9 ? `${w},` : w);
  }
  return out.join(" ");
}

function wrap(text: string, width = 56): string[] {
  const lines = [""];
  for (const word of text.split(" ")) {
    const last = lines[lines.length - 1];
    if (last && last.length + 1 + word.length > width) lines.push(word);
    else lines[lines.length - 1] = last ? `${last} ${word}` : word;
  }
  return lines;
}

const p = (text: string, cls = "t") => `<p class="${cls}">${text}</p>`;
const paragraphs = Array.from({ length: 12 }, (_, i) =>
  prose(i, 34 + ((i * 11) % 40)),
);
const BR = `<br class="b"/>`;
const EMPTY = `<p class="t"> </p>`;
/** Paragraphs stored a line at a time. */
const broken = (list = paragraphs, gap = BR) =>
  list
    .map((text) =>
      wrap(text)
        .map((l) => p(l))
        .join(""),
    )
    .join(gap);

/** A chapter in a frame of its own, as foliate shows one. */
function page(body: string): Document {
  const frame = document.createElement("iframe");
  document.body.replaceChildren(frame);
  const doc = frame.contentDocument!;
  doc.head.innerHTML = `<style>${CSS}</style>`;
  doc.body.innerHTML = `<div>${body}</div>`;
  return doc;
}

/** The text of each paragraph as the reader sees it. */
function seen(doc: Document): string[] {
  const out: string[] = [];
  let open = false;
  for (const el of doc.querySelectorAll("p")) {
    const text = el.textContent!.trim();
    if (!text) continue;
    const mark = el.getAttribute(LINE)?.split(" ") ?? [];
    if (open) {
      const space = /\s/.test(el.previousSibling?.textContent ?? "") ? " " : "";
      out[out.length - 1] +=
        (el.previousSibling === el.previousElementSibling ? "" : space) + text;
    } else out.push(text);
    open = mark.length > 0 && !mark.includes("end");
  }
  return out;
}

const untouched = (body: string) => {
  const doc = page(body);
  const before = doc.body.innerHTML;
  expect(joinLines(doc)).toBe(0);
  expect(doc.body.innerHTML).toBe(before);
};

describe("joinLines", () => {
  it.each([
    ["a line break", BR],
    ["an empty paragraph", EMPTY],
  ])("joins the lines of each paragraph, kept apart by %s", (_, gap) => {
    const doc = page(broken(paragraphs, gap));
    expect(joinLines(doc)).toBeGreaterThan(50);
    expect(seen(doc)).toEqual(paragraphs);
  });

  it("marks the block the lines are in, for its alignment", () => {
    const doc = page(broken());
    joinLines(doc);
    expect(doc.querySelector("div")!.hasAttribute(LINES)).toBe(true);
  });

  it("does its work once", () => {
    const doc = page(broken());
    joinLines(doc);
    const once = doc.body.innerHTML;
    expect(joinLines(doc)).toBe(0);
    expect(doc.body.innerHTML).toBe(once);
  });

  it("puts no space after a hyphen at the end of a line", () => {
    const lines = broken().replace(
      "</p>",
      `</p>${p("and then the whole crew went down to the old light-")}${p("house on the point to see what had become of the lamp")}`,
    );
    const doc = page(lines);
    joinLines(doc);
    expect(seen(doc).join(" ")).toContain("light-house");
  });

  it("keeps headings, centred lines and short lines apart", () => {
    const doc = page(
      p("Centred words that go on for as long as any other line", "c") +
        p("and more of them", "c") +
        p("SIGNED BY") +
        p("MARTEN OF THE HARBOUR") +
        broken() +
        p("Set on the right, a line as long as all of the others", "r") +
        p("and more", "r") +
        BR +
        p("A roster") +
        p("bread") +
        p("salt") +
        p("1. Carry the lamp up the stairs before the evening bell") +
        p("2. Carry the lamp down"),
    );
    joinLines(doc);
    const all = seen(doc);
    expect(all).toContain("and more of them");
    expect(all).toContain("SIGNED BY");
    expect(all).toContain("and more");
    expect(all).toContain("bread");
    expect(all).toContain("2. Carry the lamp down");
  });

  it("keeps verse quoted in the chapter as it is, but joins a name", () => {
    const doc = page(
      [
        broken(),
        p("The keeper climbed the stair alone by night,") +
          p("But never came back down."),
        p("The lamp was all the old keeper wanted then") +
          p("And all he left behind him was the lamp."),
        p("the oldest of the boats had come from New") + p("Haven."),
      ].join(BR),
    );
    joinLines(doc);
    const all = seen(doc);
    expect(all).toContain("But never came back down.");
    expect(all).toContain("And all he left behind him was the lamp.");
    expect(all).toContain("the oldest of the boats had come from New Haven.");
  });

  it("starts a new paragraph at an indented line", () => {
    const doc = page(
      paragraphs
        .map((text) =>
          wrap(text)
            .map((l, i) => p(l, i ? "t" : "in"))
            .join(""),
        )
        .join(""),
    );
    joinLines(doc);
    expect(seen(doc).every((s) => /[.]$/.test(s))).toBe(true);
    expect(seen(doc).length).toBeGreaterThanOrEqual(paragraphs.length);
  });

  it("moves no saved place", () => {
    const doc = page(broken());
    const nodes: Text[] = [];
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) nodes.push(walker.currentNode as Text);
    const places = () =>
      nodes.map((node) => {
        const range = doc.createRange();
        range.setStart(node, 3);
        range.setEnd(node, node.length);
        return CFI.fromRange(range);
      });
    const before = places();
    joinLines(doc);
    expect(places()).toEqual(before);
    before.forEach((cfi, i) => {
      const range = CFI.toRange(doc, CFI.parse(cfi));
      expect(range.startContainer).toBe(nodes[i]);
      expect(range.startOffset).toBe(3);
    });
  });

  it("changes nothing the search reads but spaces", () => {
    const words = (d: Document) => chapterText(d.body).raw.replace(/\s+/g, " ");
    const doc = page(broken());
    const before = words(doc);
    joinLines(doc);
    expect(words(doc)).toBe(before);
  });
});

describe("joinLines leaves alone", () => {
  it("ordinary paragraphs", () => {
    untouched(
      Array.from({ length: 40 }, (_, i) =>
        p(prose(i, 20 + ((i * 37) % 120))),
      ).join(""),
    );
  });

  it("a chapter of short ordinary paragraphs", () => {
    untouched(
      Array.from({ length: 60 }, (_, i) => p(prose(i, 8 + (i % 5)))).join(""),
    );
  });

  it("dialogue", () => {
    const said = [
      "“Did you lock the boathouse?” she asked him at last.",
      "“I did,” he said, “and I hid the key under the stone.”",
      "“Which stone?”",
      "“The flat one, by the third step, where it always is.”",
      "She laughed. “Then half the town knows where it is.”",
    ];
    untouched(Array.from({ length: 40 }, (_, i) => p(said[i % 5])).join(""));
  });

  // The hard case: no capitals to give the lines away.
  it("verse, with and without capitals", () => {
    const verse = [
      "the tide goes out, and leaves the sand,",
      "a ribbed and silver floor,",
      "and one by one the lanterns stand",
      "along the darkened shore;",
      "we count the boats, we count the men,",
      "we count the hours till day,",
      "and hear the bell begin again",
      "from half a mile away.",
    ];
    const stanza = (lines: string[]) => lines.map((l) => p(l)).join("");
    untouched(Array.from({ length: 8 }, () => stanza(verse)).join(BR));
    const capitals = verse.map((l) => l[0].toUpperCase() + l.slice(1));
    untouched(Array.from({ length: 8 }, () => stanza(capitals)).join(BR));
  });

  it("verse in long even lines", () => {
    const verse = [
      "I walked the wall at evening, when the gulls had gone to roost,",
      "and saw the river widen where the winter bar was loosed;",
      "the barges came down laden, with their lamps along the side,",
      "and every man was singing as they went out with the tide.",
    ];
    untouched(
      Array.from({ length: 10 }, () => verse.map((l) => p(l)).join("")).join(
        BR,
      ),
    );
  });

  it("a contents page", () => {
    untouched(
      Array.from({ length: 40 }, (_, i) =>
        p(`${i + 1}. The ${["lamp", "long stair", "grey cat"][i % 3]}`),
      ).join(""),
    );
  });

  it("an index", () => {
    const names = [
      "anchors, 12, 40",
      "bells, 7",
      "cats, grey, 101",
      "docks, 3",
    ];
    untouched(Array.from({ length: 60 }, (_, i) => p(names[i % 4])).join(""));
  });

  it("lines in lists, tables, quotes and code", () => {
    const lines = broken();
    untouched(`<blockquote>${lines}</blockquote>`);
    untouched(`<ul><li>${lines}</li></ul>`);
    untouched(`<table><tbody><tr><td>${lines}</td></tr></tbody></table>`);
  });

  it("centred text", () => {
    untouched(broken().replace(/class="t"/g, 'class="c"'));
  });

  it("a page too short to judge", () => {
    untouched(broken(paragraphs.slice(0, 1)));
  });
});
