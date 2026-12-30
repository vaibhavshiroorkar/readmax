import { fileURLToPath } from "node:url";
import process from "node:process";
import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { configDefaults, defineConfig } from "vitest/config";
import { patchFoliate } from "./scripts/lib/foliatePatches.ts";
import { addWebCsp, webCsp } from "./scripts/lib/webCsp.ts";
import tauri from "./src-tauri/tauri.conf.json" with { type: "json" };

// Set by `tauri android dev` so the phone can reach the dev server over the network.
const host = process.env.TAURI_DEV_HOST;

/** Applies scripts/lib/foliatePatches.ts to the vendored foliate-js. */
function foliatePatches(): Plugin {
  return {
    name: "readmax:foliate-patches",
    enforce: "pre",
    transform: (code, id) => patchFoliate(id, code),
  };
}

/** The web build's security policy. Builds only: the dev server needs an
 *  inline script of its own, so open only trusted books there. */
function webPolicy(): Plugin {
  return {
    name: "readmax:web-csp",
    apply: (_config, { command, mode }) =>
      command === "build" && mode === "web",
    transformIndexHtml: {
      order: "post",
      handler: (html) => addWebCsp(html, webCsp(tauri.app.security.csp)),
    },
  };
}

/** `vite build --mode web`: the reader-only web version, served at /app/ on
 *  the homepage. Tauri's modules become the browser stand-ins in src/web. */
const webAliases = (web: boolean): Record<string, string> =>
  web
    ? Object.fromEntries(
        Object.entries({
          "@tauri-apps/api/core": "tauri-core.ts",
          "@tauri-apps/api/event": "tauri-event.ts",
          "@tauri-apps/api/app": "tauri-app.ts",
          "@tauri-apps/plugin-log": "tauri-log.ts",
          "@tauri-apps/plugin-process": "tauri-unsupported.ts",
          "@tauri-apps/plugin-updater": "tauri-unsupported.ts",
          "readmax-core": "pkg/readmax_web.js",
        }).map(([from, file]) => [
          from,
          fileURLToPath(new URL(`./src/web/${file}`, import.meta.url)),
        ]),
      )
    : {};

export default defineConfig(({ command, mode }) => ({
  plugins: [react(), foliatePatches(), webPolicy()],
  base: mode === "web" ? "/app/" : "/",
  build: {
    ...(mode === "web" ? { outDir: "dist-web" } : {}),
    // Vite's own list with Chrome lowered from 111 to 103, the oldest WebView
    // public/old-webview.js lets through.
    target: ["chrome103", "edge111", "firefox114", "safari16.4", "ios16.4"],
  },

  define: {
    __WEB__: JSON.stringify(mode === "web"),
    // Benchmark tools: always in dev, and in builds made with VITE_BENCH=1
    // (an APK for a device that cannot reach the dev server).
    __BENCH_ENABLED__: JSON.stringify(
      command === "serve" || process.env.VITE_BENCH === "1",
    ),
  },

  resolve: {
    alias: {
      ...webAliases(mode === "web"),
      // foliate-js has no npm release, so it is a pinned git submodule.
      "foliate-js": fileURLToPath(
        new URL("./vendor/foliate-js", import.meta.url),
      ),
    },
  },

  // Keep Rust compiler errors visible in the terminal.
  clearScreen: false,
  server: {
    // Tauri expects this exact port.
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host ? { protocol: "ws", host, port: 1421 } : undefined,
    watch: { ignored: ["**/src-tauri/**"] },
  },

  test: {
    // The .wasm tests need the browser's Rust library, which takes minutes
    // to build the first time (`npm run test:web`).
    ...(mode === "web"
      ? { include: ["src/web/**/*.wasm.test.{ts,tsx}"] }
      : {
          include: ["src/**/*.test.{ts,tsx}", "scripts/**/*.test.ts"],
          exclude: [...configDefaults.exclude, "**/*.wasm.test.{ts,tsx}"],
        }),
  },
}));
