// Production build of the benchmark page alone, so React runs at full speed.
import { defineConfig, mergeConfig } from "vite";
import base from "../../../vite.config.ts";

export default defineConfig((env) =>
  mergeConfig(base(env), {
    build: {
      outDir: "dist-bench",
      emptyOutDir: true,
      rollupOptions: { input: "docs/bench/library-10k/index.html" },
    },
  }),
);
