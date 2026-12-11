// Copies the bundled reader fonts (both SIL Open Font License 1.1) into
// public/fonts/<name>/, each with one index.css for its upright and italic
// faces. Book documents load that file by URL, so it must be a plain served
// file. Only the weight axis ships: Literata's optical-size files would double
// its size (355 KB against 746 KB, measured 2026-12-12).
import {
  cpSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const FONTS = ["eb-garamond", "literata"];

for (const name of FONTS) {
  const from = join(root, "node_modules", "@fontsource-variable", name);
  const to = join(root, "public", "fonts", name);
  rmSync(to, { recursive: true, force: true });
  mkdirSync(to, { recursive: true });
  cpSync(join(from, "files"), join(to, "files"), {
    recursive: true,
    filter: (source) =>
      !source.endsWith(".woff") &&
      (!source.endsWith(".woff2") || source.includes("-wght-")),
  });
  cpSync(join(from, "LICENSE"), join(to, "LICENSE"));
  const css = ["wght.css", "wght-italic.css"]
    .map((file) => readFileSync(join(from, file), "utf8"))
    .join("\n");
  writeFileSync(join(to, "index.css"), css);
  console.log(`Copied ${name} to ${to}`);
}
