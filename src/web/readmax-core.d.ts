// What scripts/assets/build-core.ts makes in src/web/pkg/ (not in git, so
// its own types are not there when TypeScript checks a fresh checkout).
declare module "readmax-core" {
  import type { CoreLibrary } from "./core";

  /** The compiled Rust library: a class with two ways to open one. */
  export const Library: {
    open(now: number): Promise<CoreLibrary>;
    open_in_memory(now: number): CoreLibrary;
  };
  export function initSync(options: { module: BufferSource }): void;
  export default function init(options: {
    module_or_path: URL;
  }): Promise<unknown>;
}
