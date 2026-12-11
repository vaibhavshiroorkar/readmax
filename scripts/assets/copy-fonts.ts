// Copies the bundled reader font, EB Garamond (SIL Open Font License 1.1),
// into public/fonts/, with one index.css for its upright and italic faces.
// Book documents load that file by URL, so it must be a plain served file.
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
const from = join(root, "node_modules", "@fontsource-variable", "eb-garamond");
const to = join(root, "public", "fonts", "eb-garamond");

rmSync(to, { recursive: true, force: true });
mkdirSync(to, { recursive: true });
cpSync(join(from, "files"), join(to, "files"), {
  recursive: true,
  filter: (source) => !source.endsWith(".woff"),
});
cpSync(join(from, "LICENSE"), join(to, "LICENSE"));
const css = ["wght.css", "wght-italic.css"]
  .map((name) => readFileSync(join(from, name), "utf8"))
  .join("\n");
writeFileSync(join(to, "index.css"), css);
console.log(`Copied EB Garamond to ${to}`);
