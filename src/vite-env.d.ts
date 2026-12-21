/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** "1" opens the benchmark screen and runs it on start. */
  readonly VITE_BENCH_AUTORUN?: string;
  /** "1" includes the benchmark tools in a non-dev build. */
  readonly VITE_BENCH?: string;
}

/** True in dev builds and in builds made with VITE_BENCH=1. Set in vite.config.ts. */
declare const __BENCH_ENABLED__: boolean;

/** True in the reader-only web build (`vite --mode web`). Set in vite.config.ts. */
declare const __WEB__: boolean;
