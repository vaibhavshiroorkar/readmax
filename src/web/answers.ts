// Answers the page's `invoke` calls in a browser. commands.ts says who does
// what; the page's own answers are here.
import type { BookEntry, PickedBooks } from "../library/books";
import { BOOK_FORMATS } from "../library/formats";
import { logFailure } from "../util/log";
import { COMMANDS } from "./commands";
import { takeOpenBook } from "./openBook";
import { session } from "./session";

type Args = Record<string, unknown>;

export interface Options {
  headers?: Record<string, string>;
}

const SITE_PAGES: Record<string, string> = { home: "/", help: "/help/" };

/** The browser's file dialog. Must run in the tap itself: a browser opens no
 *  dialog later than that. Empty when the user cancels. */
function pickFiles(multiple: boolean): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = multiple;
    input.accept = BOOK_FORMATS.map((f) => `.${f}`).join(",");
    input.hidden = true;
    const done = () => {
      input.remove();
      resolve([...(input.files ?? [])]);
    };
    input.addEventListener("change", done);
    input.addEventListener("cancel", done);
    // Safari forgets a dialog whose input is not in the page.
    document.body.append(input);
    input.click();
  });
}

const ASKED_KEY = "readmax.web.askedToKeep";

/** Asks the browser not to clear the books when the disk gets full. Once:
 *  Firefox shows the user a question. */
function askToKeep() {
  if (localStorage.getItem(ASKED_KEY)) return;
  localStorage.setItem(ASKED_KEY, "1");
  navigator.storage?.persist?.().then(
    (kept) => console.info(`The browser keeps the books for good: ${kept}`),
    (e: unknown) => logFailure("PERSIST_FAILED", e),
  );
}

export async function addBooks(files: File[]): Promise<PickedBooks> {
  if (!files.length) return { added: [], already: [], failed: [] };
  const out = await session.call<PickedBooks>("add_books", { files });
  if (out.added.length) askToKeep();
  return out;
}

function openTab(address: string): null {
  window.open(address, "_blank", "noopener");
  return null;
}

/** A reload opens the book again that was open. */
async function reopened() {
  const hash = takeOpenBook();
  const books = hash ? await session.call<BookEntry[]>("library_books") : [];
  const book = books.find((b) => b.hash === hash && b.copies > 0);
  return { opened: book ? [{ book, inLibrary: true }] : [], failed: [] };
}

function pageAnswer(command: string, args: Args): unknown {
  switch (command) {
    case "pick_books":
      return pickFiles(true).then(addBooks);
    case "locate_book":
      return pickFiles(false).then((files) =>
        files.length
          ? session.call("locate", { hash: args.hash, files })
          : "cancelled",
      );
    case "open_incoming":
      return reopened();
    case "open_site_page":
      return openTab(SITE_PAGES[String(args.page)]);
    case "search_web":
      return openTab(
        `https://www.google.com/search?q=${encodeURIComponent(String(args.text))}`,
      );
    default:
      throw new Error(`the page has no answer to ${command}`);
  }
}

export async function answer(
  command: string,
  args: Args | Uint8Array = {},
  options: Options = {},
): Promise<unknown> {
  const who = COMMANDS[command];
  if (!who) throw new Error(`"${command}" is not in src/web/commands.ts.`);
  if (typeof who === "object")
    throw new Error(`"${command}" needs the Readmax app: ${who.hidden}.`);
  // The one command that sends bytes, with the rest in headers.
  if (args instanceof Uint8Array)
    return session.call(command, {
      image: args,
      hash: options.headers?.hash,
      custom: options.headers?.["cover-kind"] === "custom",
    });
  if (who === "page") return pageAnswer(command, args);
  return session.call(command, args);
}
