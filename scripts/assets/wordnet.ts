// Turns Open English WordNet's XML (WN-LMF) into the small table the app
// looks words up in. The input is pinned by hash (make-dictionary.ts) and
// writes one element per line, so a line reader is enough: no XML library.

export type Sense = [
  lemma: string,
  pos: string,
  definition: string,
  example: string,
];
/** An irregular form belongs to one part of speech: "drew" is only the verb. */
export type Form = [form: string, lemma: string, pos: string];

const ENTITIES: Record<string, string> = {
  "&apos;": "'",
  "&quot;": '"',
  "&lt;": "<",
  "&gt;": ">",
  "&amp;": "&",
};

function unescape(text: string): string {
  return text.replace(/&(apos|quot|lt|gt|amp);/g, (e) => ENTITIES[e]);
}

/** Tabs and line breaks would break the table's lines. */
function clean(text: string): string {
  return unescape(text).replace(/\s+/g, " ").trim();
}

function attr(line: string, name: string): string | null {
  const m = new RegExp(`\\s${name}="([^"]*)"`).exec(line);
  return m ? unescape(m[1]) : null;
}

const byText = (a: readonly string[], b: readonly string[]) => {
  for (let i = 0; i < a.length; i++)
    if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
  return 0;
};

export function convertWordnet(lines: Iterable<string>): {
  senses: Sense[];
  forms: Form[];
} {
  const wanted: [lemma: string, pos: string, synset: string][] = [];
  const forms: Form[] = [];
  const definitions = new Map<string, string>();
  const examples = new Map<string, string>();
  let lemma: string | null = null;
  let pos: string | null = null;
  let synset: string | null = null;

  for (const line of lines) {
    const t = line.trim();
    if (t.startsWith("<Lemma ")) {
      lemma = attr(t, "writtenForm");
      pos = attr(t, "partOfSpeech");
    } else if (t.startsWith("<Form ") && lemma && pos) {
      const form = attr(t, "writtenForm");
      if (form) forms.push([form, lemma, pos]);
    } else if (t.startsWith("<Sense ") && lemma && pos) {
      const id = attr(t, "synset");
      if (id) wanted.push([lemma, pos, id]);
    } else if (t.startsWith("</LexicalEntry>")) {
      lemma = pos = null;
    } else if (t.startsWith("<Synset ")) {
      synset = attr(t, "id");
    } else if (synset && t.startsWith("<Definition")) {
      const m = /^<Definition[^>]*>(.*)<\/Definition>$/.exec(t);
      if (m) definitions.set(synset, clean(m[1]));
    } else if (synset && t.startsWith("<Example") && !examples.has(synset)) {
      const m = /^<Example[^>]*>(.*)<\/Example>$/.exec(t);
      if (m) examples.set(synset, clean(m[1]));
    } else if (t.startsWith("</Synset>")) {
      synset = null;
    }
  }

  const senses = wanted.map(([w, p, id]): Sense => {
    const definition = definitions.get(id);
    if (definition === undefined)
      throw new Error(`WordNet: synset ${id} (for "${w}") has no definition`);
    return [w, p, definition, examples.get(id) ?? ""];
  });
  // By word and part of speech only. The sort is stable, so each word keeps
  // WordNet's own order of senses, most common first.
  senses.sort((a, b) => byText(a.slice(0, 2), b.slice(0, 2)));
  forms.sort(byText);
  return { senses, forms };
}

/** The file Rust embeds: a comment line, then `w` and `f` rows. */
export function toTable(data: { senses: Sense[]; forms: Form[] }): string {
  const rows = [
    "# Open English WordNet 2026, CC BY 4.0 and the WordNet licence. Made by scripts/assets/make-dictionary.ts.",
    ...data.senses.map((s) => ["w", ...s].join("\t")),
    ...data.forms.map((f) => ["f", ...f].join("\t")),
  ];
  return rows.join("\n") + "\n";
}
