// Pure text edits for a version bump, kept apart from the git and file
// work in prepare.ts so they can be unit tested.

const SEMVER = /^\d+\.\d+\.\d+$/;

export function checkVersion(v: string): string {
  if (!SEMVER.test(v)) throw new Error(`Not a version: ${v}`);
  return v;
}

/** Turn the Unreleased section into `## version (date)` under a new empty Unreleased. */
export function stampChangelog(
  text: string,
  version: string,
  date: string,
): string {
  const head = "## Unreleased\n";
  const at = text.indexOf(head);
  if (at < 0) throw new Error("CHANGELOG has no '## Unreleased' section");
  const rest = text.slice(at + head.length);
  const next = rest.search(/^## /m);
  const body = next < 0 ? rest : rest.slice(0, next);
  if (!body.trim()) throw new Error("CHANGELOG Unreleased section is empty");
  return `${text.slice(0, at)}${head}\n## ${version} (${date})\n${rest}`;
}

/** Replace the first `"version": "x"` in a JSON file's text. */
export function bumpJson(text: string, version: string): string {
  return replaceOnce(
    text,
    /("version":\s*")\d+\.\d+\.\d+(")/,
    `$1${version}$2`,
    "JSON version",
  );
}

/** Replace the package version line in Cargo.toml (the first one). */
export function bumpCargo(text: string, version: string): string {
  return replaceOnce(
    text,
    /^version = "\d+\.\d+\.\d+"/m,
    `version = "${version}"`,
    "Cargo version",
  );
}

/** Replace every mention of the old version on README's Status line.
 *  The README since 449ed9e has no Status line and names no version, so
 *  there is nothing to bump; a Status line with another version is a
 *  mistake and stops the release. */
export function bumpReadme(text: string, from: string, to: string): string {
  const lines = text.split("\n");
  const i = lines.findIndex((l) => l.startsWith("Status: "));
  if (i < 0) {
    console.log("README has no Status line: no version to bump there.");
    return text;
  }
  if (!lines[i].includes(from))
    throw new Error(`README Status line does not mention ${from}`);
  lines[i] = lines[i].split(from).join(to);
  return lines.join("\n");
}

function replaceOnce(
  text: string,
  re: RegExp,
  to: string,
  what: string,
): string {
  if (!re.test(text)) throw new Error(`No ${what} found`);
  return text.replace(re, to);
}
