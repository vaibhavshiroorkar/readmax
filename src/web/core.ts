// The Rust library as the worker sees it (src-tauri/web/src/browser.rs).

/** A file Rust reads in pieces, without waiting. */
export interface PickedFile {
  readonly name: string;
  readonly size: number;
  /** Modified time, Unix milliseconds. */
  readonly mtime: number;
  read(start: number, end: number): Uint8Array;
}

/** Makes a file readable for Rust. */
export type Pick = (
  file: Blob,
  name: string,
  mtime: number,
) => Promise<PickedFile>;

/** Folder, file name, and the image; null: delete it. */
export type CoverChange = ["covers" | "custom", string, Uint8Array | null];

/** Answers that carry a list or an object are JSON text. */
export interface CoreLibrary {
  call(command: string, args: string, now: number): string;
  look(file: PickedFile): string;
  add(file: PickedFile, hash: string, now: number): string;
  opened(
    hash: string,
    file: PickedFile | undefined,
    record: boolean,
    now: number,
  ): void;
  save_cover(
    hash: string,
    image: Uint8Array,
    custom: boolean,
    now: number,
  ): number;
  cover_changes(): CoverChange[];
}
