// The library in a browser: the shared Rust code decides, and this keeps the
// files it needs. Runs in the worker (worker.ts); tests run it as it is.
import type { BookEntry, PickedBooks, Position } from "../library/books";
import type { LibraryFile } from "../library/library";
import { logFailure } from "../util/log";
import type { OldBook } from "./carryOver";
import type { CoreLibrary, Pick, PickedFile } from "./core";
import type { FileFolder, Files } from "./files";
import { jobQueue } from "./queue";

type Args = Record<string, unknown>;

interface Look {
  hash: string;
  known: string | null;
}

type Added =
  | { added: BookEntry; already?: undefined }
  | { added?: undefined; already: PickedBooks["already"][number] };

/** True when two files hold the same bytes. */
async function sameBytes(a: Blob, b: Blob): Promise<boolean> {
  if (a.size !== b.size) return false;
  const CHUNK = 4 * 1024 * 1024;
  for (let at = 0; at < a.size; at += CHUNK) {
    const [x, y] = await Promise.all(
      [a, b].map(
        async (f) =>
          new Uint8Array(await f.slice(at, at + CHUNK).arrayBuffer()),
      ),
    );
    if (x.some((byte, i) => byte !== y[i])) return false;
  }
  return true;
}

export class LibraryService {
  private readonly inTurn = jobQueue();
  /** Rust stopped in the middle of something and cannot go on. */
  private broken = false;

  constructor(
    private readonly core: CoreLibrary,
    private readonly files: Files,
    private readonly pick: Pick,
    private readonly now: () => number = Date.now,
  ) {}

  answer(command: string, args: Args = {}): Promise<unknown> {
    // No database needed, so covers do not wait for a book being added.
    if (command === "cover_file") return this.coverFile(String(args.path));
    if (command === "add_books") return this.addBooks(args.files as File[]);
    return this.inTurn(() => this.run(command, args));
  }

  /** Removes book files without a book: the browser was closed while one was
   *  being added or deleted. Listing thousands of files takes seconds, so
   *  other jobs go on meanwhile: what they add is known by the time this
   *  compares. */
  async tidy(): Promise<void> {
    const names = await this.files.names("books");
    return this.inTurn(async () => {
      const known = new Set(
        this.call<LibraryFile[]>("library_files").map((f) => f.hash),
      );
      for (const name of names)
        if (!known.has(name)) await this.files.remove("books", name);
    });
  }

  private async run(command: string, args: Args): Promise<unknown> {
    if (this.broken)
      throw new Error("Readmax stopped working. Reload the page.");
    try {
      return await this.handle(command, args);
    } catch (e) {
      if (e instanceof WebAssembly.RuntimeError) this.broken = true;
      throw e;
    }
  }

  private async handle(command: string, args: Args): Promise<unknown> {
    switch (command) {
      case "add_book":
        return this.addBook(args.file as File);
      case "locate":
        return this.locate(String(args.hash), args.files as File[]);
      case "move_in":
        return this.moveIn(args.book as OldBook);
      case "read_book":
        return this.readBook(String(args.hash), args.recordOpen !== false);
      case "covers_dir":
        return { cached: "covers", custom: "custom" };
      case "save_cover": {
        const version = this.core.save_cover(
          String(args.hash),
          args.image as Uint8Array,
          args.custom === true,
          this.now(),
        );
        await this.writeCovers();
        return version;
      }
      case "delete_book": {
        // The book first: a file left over is removed at the next start.
        this.call("delete_book", args);
        await this.writeCovers();
        await this.files.remove("books", String(args.hash));
        return null;
      }
      default: {
        const value = this.call(command, args);
        await this.writeCovers();
        return value;
      }
    }
  }

  private call<T>(command: string, args: Args = {}, now = this.now()): T {
    return JSON.parse(this.core.call(command, JSON.stringify(args), now)) as T;
  }

  private async writeCovers(): Promise<void> {
    for (const [folder, name, jpeg] of this.core.cover_changes()) {
      if (jpeg)
        await this.files.write(
          folder,
          name,
          new Blob([new Uint8Array(jpeg)], { type: "image/jpeg" }),
        );
      else await this.files.remove(folder, name);
    }
  }

  private coverFile(path: string): Promise<Blob | null> {
    const [folder, name] = path.split("/");
    return this.files.read(folder as FileFolder, name);
  }

  private picked(file: File): Promise<PickedFile> {
    return this.pick(file, file.name, file.lastModified);
  }

  private look(file: PickedFile): Look {
    return JSON.parse(this.core.look(file)) as Look;
  }

  /** Adds each file. One that fails does not stop the rest. Each takes its
   *  own turn, so a place read meanwhile is saved between two of them. */
  private async addBooks(files: File[]): Promise<PickedBooks> {
    const out: PickedBooks = { added: [], already: [], failed: [] };
    for (const file of files) {
      try {
        const one = await this.inTurn(() => this.run("add_book", { file }));
        const { added, already } = one as Added;
        if (added) out.added.push(added);
        else out.already.push(already);
      } catch (e) {
        if (this.broken) throw e;
        out.failed.push(`${file.name}: ${logFailure("ADD_BOOK_FAILED", e)}`);
      }
    }
    return out;
  }

  private async addBook(file: File): Promise<Added> {
    const picked = await this.picked(file);
    const { hash, known } = this.look(picked);
    if (known && (await this.hasFile(hash, known, file)))
      return { already: { name: file.name, path: known, hash } };
    return { added: await this.keep(file, picked, hash) };
  }

  /** Whether the library has this very file. False when it lost its own.
   *  An id reads only parts of a file, so two files can share one. */
  private async hasFile(
    hash: string,
    known: string,
    file: File,
  ): Promise<boolean> {
    const kept = await this.files.read("books", hash);
    if (!kept) return false;
    if (await sameBytes(kept, file)) return true;
    const name = known.slice(known.lastIndexOf("/") + 1);
    throw new Error(
      `Readmax cannot tell it from "${name}", which is already in your library.`,
    );
  }

  /** The file first, then the book: a book never points at no file. */
  private async keep(
    file: File,
    picked: PickedFile,
    hash: string,
    now = this.now(),
  ): Promise<BookEntry> {
    await this.files.write("books", hash, file);
    let added: string;
    try {
      added = this.core.add(picked, hash, now);
    } catch (e) {
      // Rust cannot be asked any more; the next start clears the file.
      if (e instanceof WebAssembly.RuntimeError) throw e;
      if (!this.call<BookEntry[]>("library_books").some((b) => b.hash === hash))
        await this.files.remove("books", hash);
      throw e;
    }
    // The book is in: without its picture it shows a made cover.
    await this.writeCovers().catch((e: unknown) =>
      logFailure("COVER_WRITE_FAILED", e),
    );
    return JSON.parse(added) as BookEntry;
  }

  /** Adds a book of the version without a library, with its own times. What
   *  the library already has and is newer stays. */
  private async moveIn(old: OldBook): Promise<null> {
    const { entry, position, marks } = old;
    const picked = await this.picked(old.file);
    const { hash, known } = this.look(picked);
    if (!known || !(await this.hasFile(hash, known, old.file)))
      await this.keep(old.file, picked, hash, entry.addedAt);
    const book = this.call<BookEntry[]>("library_books").find(
      (b) => b.hash === hash,
    );
    // Not opened yet: new, or the last try stopped before it got this far.
    if (!book?.lastOpened) {
      // It kept the title it read in the book as a renamed one.
      this.call("set_book_meta", {
        hash,
        title: entry.customTitle ?? entry.title,
        author: entry.author,
      });
      if (entry.lastOpened)
        this.core.opened(hash, picked, true, entry.lastOpened);
    }
    const place = this.call<Position | null>("get_position", { hash });
    if (position && (!place || place.updatedAt < position.updatedAt))
      this.call(
        "save_position",
        { hash, locator: position.locator },
        position.updatedAt,
      );
    this.call("save_marks", { marks: marks.map((m) => ({ ...m, hash })) });
    return null;
  }

  /** Takes only the missing book's own file, so its place still fits. */
  private async locate(
    hash: string,
    files: File[],
  ): Promise<"found" | "different"> {
    for (const file of files) {
      const picked = await this.picked(file);
      if (this.look(picked).hash !== hash) continue;
      await this.keep(file, picked, hash);
      return "found";
    }
    return "different";
  }

  private async readBook(hash: string, record: boolean): Promise<ArrayBuffer> {
    const file = await this.files.read("books", hash);
    const picked = file ? await this.pick(file, hash, 0) : undefined;
    this.core.opened(hash, picked, record, this.now());
    if (!file) throw new Error("The book's file is missing.");
    return file.arrayBuffer();
  }
}
