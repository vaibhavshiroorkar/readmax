// foliate-js metadata values can be a string, a language map
// ({ en: "Title", fr: "Titre" }) or, for people, objects with a `name`.

type LanguageMap = string | Record<string, string> | null | undefined;
type Contributor = LanguageMap | { name?: LanguageMap };

export function fromLanguageMap(value: LanguageMap): string {
  if (!value) return "";
  if (typeof value === "string") return value;
  const first = Object.values(value)[0];
  return typeof first === "string" ? first : "";
}

function contributorName(c: Contributor): string {
  if (c && typeof c === "object" && "name" in c)
    return fromLanguageMap(c.name as LanguageMap);
  return fromLanguageMap(c as LanguageMap);
}

export function formatAuthors(value: Contributor | Contributor[]): string {
  const list = Array.isArray(value) ? value : [value];
  return list
    .map(contributorName)
    .filter((name) => name.trim() !== "")
    .join(", ");
}
