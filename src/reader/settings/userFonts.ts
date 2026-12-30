// Fonts the user adds (src-tauri/src/fonts). The Rust side keeps the files;
// here each one becomes a blob URL for book frames and a FontFace for the
// app's own UI, so the Text sheet can preview it.
import { invoke } from "@tauri-apps/api/core";
import { can } from "../../platform/abilities";

export interface UserFont {
  id: string;
  family: string;
  /** CSS weight, 100 to 900. */
  weight: number;
  italic: boolean;
}

export interface FontFile extends UserFont {
  /** blob: URL of the file, valid until the app closes. */
  url: string;
}

/** The CSS family name for an added font. The prefix keeps it apart from a
 *  system font of the same name, which the browser would use if the file
 *  failed to load. */
export function cssFamily(family: string): string {
  const escaped = faceName(family).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  return `"${escaped}"`;
}

/** The same name, unquoted, as the FontFace constructor takes it: quotes
 *  there would become part of the name. */
export function faceName(family: string): string {
  return `Readmax user ${family}`;
}

/** Every family, once, in the order the files came. */
export function families(files: readonly UserFont[]): string[] {
  return [...new Set(files.map((f) => f.family))];
}

/** Shows the system file dialog and adds the picked font. Null when the user
 *  cancels; rejects with a message when the file is not a usable font. */
export function pickFont(): Promise<UserFont | null> {
  return invoke("pick_font");
}

export function removeFont(id: string): Promise<void> {
  return invoke("remove_font", { id });
}

async function load(font: UserFont): Promise<FontFile> {
  const bytes = await invoke<ArrayBuffer>("read_font", { id: font.id });
  const face = new FontFace(faceName(font.family), bytes, {
    weight: String(font.weight),
    style: font.italic ? "italic" : "normal",
  });
  document.fonts.add(await face.load());
  const url = URL.createObjectURL(new Blob([bytes], { type: "font/sfnt" }));
  return { ...font, url };
}

// Loaded once per app run; the reader opens and closes often.
let cache: Promise<FontFile[]> | null = null;

/** Every added font, loaded. A file that fails to load is logged and left
 *  out, so one bad file does not hide the rest. */
export function loadUserFonts(): Promise<FontFile[]> {
  if (!can.ownFonts) return Promise.resolve([]);
  cache ??= invoke<UserFont[]>("list_fonts").then(async (list) => {
    const loaded = await Promise.allSettled(list.map(load));
    return loaded.flatMap((r, i) => {
      if (r.status === "fulfilled") return [r.value];
      console.error(
        `Could not load the added font ${list[i].family}`,
        r.reason,
      );
      return [];
    });
  });
  return cache;
}

/** Adds a picked font to the loaded set. */
export async function addUserFont(font: UserFont): Promise<FontFile[]> {
  const [files, file] = await Promise.all([loadUserFonts(), load(font)]);
  const next = [...files.filter((f) => f.id !== font.id), file];
  cache = Promise.resolve(next);
  return next;
}

/** Removes every file of a family, on disk and from the loaded set. */
export async function removeUserFamily(family: string): Promise<FontFile[]> {
  const files = await loadUserFonts();
  const gone = files.filter((f) => f.family === family);
  for (const f of gone) {
    await removeFont(f.id);
    URL.revokeObjectURL(f.url);
  }
  const next = files.filter((f) => f.family !== family);
  cache = Promise.resolve(next);
  return next;
}
