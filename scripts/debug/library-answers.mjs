// Records what the library commands answer, so that two builds can be
// compared: the two files must be equal.
//   node scripts/debug/library-answers.mjs <port> <books-folder> <out.json>
// Needs a debug build with an empty data folder and an open DevTools port
// (CLAUDE.md, "Driving a debug build"). The books folder must be a throwaway
// copy of samples/generated/library: files in it are renamed and deleted.
// With `pick` as the folder it opens the system's folder picker and waits:
// Android gives access to a folder no other way.
// Not called, since they open a file dialog: pick_books, files_add and
// locate_book.
import { writeFileSync } from "node:fs";

const [port, booksFolder, out] = process.argv.slice(2);
if (!port || !booksFolder || !out) {
  console.error(
    "usage: node scripts/debug/library-answers.mjs <port> <books-folder> <out.json>",
  );
  process.exit(2);
}

const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const page = pages.find((p) => p.url.includes("tauri.localhost"));
if (!page) throw new Error("no Readmax page on this port");
const socket = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  socket.onopen = resolve;
  socket.onerror = reject;
});
const waiting = new Map();
let lastId = 0;
socket.onmessage = ({ data }) => {
  const { id, result } = JSON.parse(data);
  waiting.get(id)?.(result);
  waiting.delete(id);
};

async function inPage(expression) {
  const id = ++lastId;
  const reply = await new Promise((resolve) => {
    waiting.set(id, resolve);
    const params = { expression, awaitPromise: true, returnByValue: true };
    socket.send(JSON.stringify({ id, method: "Runtime.evaluate", params }));
  });
  if (reply.exceptionDetails)
    throw new Error(reply.exceptionDetails.exception?.description);
  return reply.result.value;
}

// A book's bytes are recorded as their length and a checksum.
await inPage(`{
  const { invoke, transformCallback } = window.__TAURI_INTERNALS__;
  window.__scans = [];
  window.__ask = async (command, args, options) => {
    try {
      const value = await invoke(command, args, options);
      if (!(value instanceof ArrayBuffer)) return { value };
      let sum = 0;
      for (const byte of new Uint8Array(value)) sum = (sum * 31 + byte) >>> 0;
      return { value: { bytes: value.byteLength, sum } };
    } catch (e) {
      return { error: typeof e === "string" ? e : JSON.stringify(e) };
    }
  };
  invoke("plugin:event|listen", {
    event: "library:scanned",
    target: { kind: "Any" },
    handler: transformCallback((e) => void window.__scans.push(e.payload.folderId)),
  });
}`);

const answers = [];
const ask = async (command, args = {}, options) => {
  const call = [command, args, options].map((v) => JSON.stringify(v ?? null));
  return inPage(`window.__ask(${call.join(", ")} ?? undefined)`);
};
/** Asks, and keeps the answer for the comparison. */
const record = async (command, args, options) => {
  const answer = await ask(command, args, options);
  answers.push({ command, args: args ?? {}, ...answer });
  return answer.value;
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Scans run one at a time, in order. Each round asks for one more scan of the
 *  folder and waits for its end, so after four rounds no older job is left.
 *  The page then draws PDF covers by itself: wait for those too. */
async function settled(folderId) {
  const ended = `window.__scans.filter((id) => id === ${folderId}).length`;
  let same = 0;
  let before = "";
  for (let round = 0; round < 200 && same < 4; round++) {
    const count = await inPage(ended);
    await ask("rescan_folder", { id: folderId });
    for (let i = 0; (await inPage(ended)) === count; i++) {
      if (i === 600) throw new Error("no scan ended in 60 s");
      await sleep(100);
    }
    const now = JSON.stringify(await ask("library_books"));
    const drawn = (await ask("covers_to_render")).value.length === 0;
    same = drawn && now === before ? same + 1 : 0;
    before = now;
    if (!drawn) await sleep(300);
  }
  if (same < 4) throw new Error("the library does not settle");
}

/** The id of a folder inside a library folder: only a listing knows it. */
async function dirId({ id, path }, ...names) {
  let dir = path;
  for (const name of names) {
    const items = (await ask("files_list", { folderId: id, dir })).value;
    dir = items.find((item) => item.isDir && item.name === name)?.id;
    if (!dir) throw new Error(`no folder ${names.join("/")} in ${path}`);
  }
  return dir;
}

async function readEverything(added) {
  const books = await record("library_books");
  for (const { hash } of books) {
    await record("read_book", { hash, recordOpen: false });
    await record("get_position", { hash });
    await record("book_marks", { hash });
    await record("book_files", { hash });
  }
  await record("recent_books", { limit: 5 });
  for (const command of [
    "sync_marks_state",
    "sync_own_positions",
    "sync_library_state",
    "library_files",
    "list_shelves",
    "covers_dir",
    "covers_to_render",
    "library_problems",
    "get_rules",
    "default_rules",
    "library_folders",
    "main_folder",
    "files_locations",
  ])
    await record(command);
  for (const { id } of (await ask("library_folders")).value) {
    await record("preview_folder", { id });
    await record("files_list", { folderId: id, dir: null });
  }
  for (const names of [["Comics"], ["Novels"], ["Novels", "Backup"]]) {
    const dir = await dirId(added, ...names);
    await record("files_list", { folderId: added.id, dir });
  }
  const outside = `${added.path}/../Elsewhere`;
  await record("files_list", { folderId: added.id, dir: outside });
  await record("files_list", { folderId: null, dir: null });
}

async function changeEverything(added) {
  const folderId = added.id;
  const hashes = (await ask("library_books")).value.map((b) => b.hash).sort();
  const [a, b, c, d] = hashes;
  const page = { kind: "page", index: 3, total: 9, fraction: 0.25 };
  const cfi = { kind: "cfi", cfi: "epubcfi(/6/4!/4/2)", fraction: 0.5 };

  await record("save_position", { hash: a, locator: page });
  await record("save_position", {
    hash: b,
    locator: { ...cfi, snippet: "Some words" },
  });
  await record("save_position", { hash: "none", locator: page });
  await record("set_book_meta", { hash: a, title: "Meta", author: "Someone" });
  await record("note_open", { hash: a, error: "It did not open" });
  await record("note_open", { hash: b, error: null });
  await record("set_read_mark", { hashes: [a, b], mark: "finished" });
  await record("set_read_mark", { hashes: [b], mark: null });
  await record("set_favourite", { hashes: [b, c], favourite: true });
  const mark = {
    id: "made-up-mark",
    hash: a,
    kind: "bookmark",
    locator: page,
    chapter: "Chapter 1",
    text: "First words",
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
    deleted: false,
  };
  await record("save_marks", { marks: [mark] });
  await record("set_book_title", { hash: c, title: "A title of my own" });
  await record("set_series", { hash: d, series: "Made up", index: 2.5 });
  await record("set_tags", { hash: a, tags: ["one", "Two", "one", " "] });

  const shelf = await record("create_shelf", { name: "First/Inner" });
  const other = await record("create_shelf", { name: "Second" });
  await record("create_shelf", { name: "Second" });
  await record("create_shelf", { name: " " });
  const add = { hashes: [a, b, c], add: shelf.id, remove: null };
  await record("change_shelves", add);
  await record("set_on_shelf", { shelfId: other.id, hash: d, on: true });
  await record("order_groups", { ids: [other.id, shelf.id] });
  await record("rename_group", { from: "First", to: "Third" });
  await record("list_shelves");
  await record("delete_group", { path: "Second", subgroups: false });

  await record("mark_no_cover", { hash: d });
  // A 1 x 1 PNG, then bytes that are no picture.
  const png =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
  for (const [bytes, headers] of [
    [png, { hash: a, "cover-kind": "custom" }],
    [png, { hash: b }],
    [btoa("not a picture"), { hash: b }],
  ]) {
    const answer = await inPage(
      `window.__ask("save_cover", Uint8Array.from(atob("${bytes}"), (c) => c.charCodeAt(0)), ${JSON.stringify({ headers })})`,
    );
    answers.push({ command: "save_cover", args: headers, ...answer });
  }
  await record("library_books");
  await record("reset_custom_cover", { hash: a });

  await record("set_main_folder", { id: folderId });
  await record("adopt_main_folder", { id: folderId });
  await record("ensure_main_folder");
  await record("set_main_folder", { id: 99 });

  const files = (await ask("library_files")).value;
  const byHash = Object.groupBy(files, (f) => f.hash);
  const twice = Object.entries(byHash).find(([, files]) => files.length > 1);
  if (twice)
    await record("keep_one_copy", { hash: twice[0], keep: twice[1][0].path });
  const failed = (await ask("library_problems")).value.failures;
  if (failed[0]) {
    await record("retry_failed_file", { id: failed[0].id });
    await record("dismiss_failure", { id: failed[0].id });
  }
  await record("retry_failed_file", { id: 9999 });

  const made = { folderId, dir: added.path, name: "New folder" };
  const newDir = await record("files_new_folder", { args: made });
  await record("files_new_folder", { args: made });
  const dir = await dirId(added, "Novels");
  const items = (await ask("files_list", { folderId, dir })).value;
  const novels = items.filter((i) => /epub$/i.test(i.name));
  if (novels.length < 3) throw new Error("not the made-up library");
  await record("files_rename", {
    args: { folderId, dir, id: novels[0].id, name: "Renamed" },
  });
  await record("files_move", {
    args: {
      fromFolder: folderId,
      fromDir: dir,
      ids: [novels[1].id],
      toFolder: folderId,
      toDir: newDir,
    },
  });
  await record("files_delete", { args: { folderId, ids: [novels[2].id] } });
  await settled(folderId);
  await record("delete_book", { hash: d });

  const rules = (await ask("get_rules")).value;
  // Not refused, so everything the standard rules left out comes in.
  await record("set_rules", { rules: { ...rules, exclude: ["["] } });
  await settled(folderId);
  const stricter = [...rules.exclude, "*Saga 02*"];
  await record("set_rules", {
    rules: { exclude: stricter, minPdfKb: 0, minPdfPages: 1 },
  });
  await record("rescan_folder", { id: null });
  await settled(folderId);
}

/** Leaves only what must be the same in two runs. */
function plain(value, hide) {
  if (typeof value === "number") return value > 1e12 ? "time" : value;
  if (typeof value === "string")
    return hide.reduce((text, [from, to]) => text.replaceAll(from, to), value);
  if (Array.isArray(value)) return value.map((v) => plain(v, hide));
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map((key) => [key, plain(value[key], hide)]),
  );
}

if ((await ask("library_books")).value?.length !== 0)
  throw new Error("the library is not empty: use a build with no data yet");
// Not recorded: the two ways to pick differ by name, and the preview is asked
// for again below.
const picked =
  booksFolder === "pick"
    ? await ask("pick_library_folder")
    : await ask("debug_pick_folder", { path: booksFolder });
if (!picked.value) throw new Error(`no folder: ${picked.error ?? "cancelled"}`);
const added = await record("add_picked_folder");
await settled(added.id);
await readEverything(added);
await changeEverything(added);
await readEverything(added);
const folders = (await ask("library_folders")).value;
await record("remove_folder", { id: added.id });
await record("library_books");

// Made at random in each new database.
const { library } = (await ask("sync_marks_state")).value;
const dirs = Object.values((await ask("covers_dir")).value);
// The app makes this one itself, named after the build.
const own = folders.find((f) => f.id !== added.id)?.path;
const hide = [
  [added.path, "<folder>"],
  ...dirs.map((dir, i) => [dir, `<covers ${i}>`]),
  [library, "<library>"],
  ...(own ? [[own, "<own folder>"]] : []),
];
writeFileSync(out, `${JSON.stringify(plain(answers, hide), null, 1)}\n`);
const failures = answers.filter((a) => a.error).length;
console.log(`${answers.length} answers, ${failures} of them errors: ${out}`);
socket.close();
