import { describe, expect, it } from "vitest";
import { convertWordnet } from "./wordnet.ts";

const SAMPLE = `<?xml version="1.0" encoding="UTF-8"?>
<LexicalResource>
  <Lexicon id="oewn">
    <LexicalEntry id="oewn-run-v">
      <Lemma writtenForm="run" partOfSpeech="v"/>
      <Form writtenForm="ran"/>
      <Sense id="oewn-run__2.38.00.." synset="oewn-01930874-v"/>
    </LexicalEntry>
    <LexicalEntry id="oewn-run-n">
      <Lemma writtenForm="run" partOfSpeech="n"/>
      <Sense id="oewn-run__1.04.00.." synset="oewn-00449695-n"/>
    </LexicalEntry>
    <LexicalEntry id="oewn--ap-hood-n">
      <Lemma writtenForm="&apos;hood" partOfSpeech="n"/>
      <Sense id="x" synset="oewn-08242255-n"/>
    </LexicalEntry>
    <Synset id="oewn-01930874-v" ili="i1" partOfSpeech="v" members="oewn-run-v">
      <Definition>move fast by using one&apos;s feet</Definition>
      <Example dc:source="x">Don&apos;t run--you&apos;ll be out of breath</Example>
      <Example>a second example</Example>
    </Synset>
    <Synset id="oewn-00449695-n" partOfSpeech="n">
      <Definition>a score in baseball &amp; cricket</Definition>
    </Synset>
    <Synset id="oewn-08242255-n" partOfSpeech="n">
      <Definition>a neighborhood</Definition>
    </Synset>
  </Lexicon>
</LexicalResource>`;

describe("convertWordnet", () => {
  const out = convertWordnet(SAMPLE.split("\n"));

  it("writes one sense per line with its definition and first example", () => {
    expect(out.senses).toEqual([
      ["'hood", "n", "a neighborhood", ""],
      ["run", "n", "a score in baseball & cricket", ""],
      [
        "run",
        "v",
        "move fast by using one's feet",
        "Don't run--you'll be out of breath",
      ],
    ]);
  });

  it("keeps WordNet's order of senses, most common first", () => {
    const two = SAMPLE.replace(
      '<Sense id="oewn-run__1.04.00.." synset="oewn-00449695-n"/>',
      '<Sense id="a" synset="oewn-00449695-n"/>\n      <Sense id="b" synset="oewn-08242255-n"/>',
    );
    const nouns = convertWordnet(two.split("\n")).senses.filter(
      ([w, p]) => w === "run" && p === "n",
    );
    expect(nouns.map((s) => s[2])).toEqual([
      "a score in baseball & cricket",
      "a neighborhood",
    ]);
  });

  it("keeps irregular forms with their part of speech", () => {
    expect(out.forms).toEqual([["ran", "run", "v"]]);
  });

  it("fails loudly on a sense whose synset has no definition", () => {
    const broken = SAMPLE.replace(
      '<Synset id="oewn-08242255-n" partOfSpeech="n">\n      <Definition>a neighborhood</Definition>',
      '<Synset id="oewn-08242255-n" partOfSpeech="n">',
    );
    expect(() => convertWordnet(broken.split("\n"))).toThrow(/08242255/);
  });
});
