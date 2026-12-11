/// <reference types="vitest/config" />
import { fileURLToPath } from "node:url";
import process from "node:process";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

// Set by `tauri android dev` so the phone can reach the dev server over the network.
const host = process.env.TAURI_DEV_HOST;

/**
 * foliate-js finds PDF.js files with `new URL(`vendor/pdfjs/${path}`, import.meta.url)`.
 * Vite cannot bundle that pattern (it emits an unresolved import.meta.glob), so
 * point it at public/pdfjs/, which scripts/assets/copy-pdfjs.ts fills.
 */
function foliatePdfjsPath(): Plugin {
  const original =
    "const pdfjsPath = path => new URL(`vendor/pdfjs/${path}`, import.meta.url).toString()";
  const replacement =
    "const pdfjsPath = path => new URL(`pdfjs/${path}`, document.baseURI).toString()";
  return {
    name: "readmax:foliate-pdfjs-path",
    enforce: "pre",
    transform(code, id) {
      if (!id.replaceAll("\\", "/").endsWith("vendor/foliate-js/pdf.js"))
        return;
      if (!code.includes(original))
        throw new Error(
          "foliate-js pdf.js changed: update foliatePdfjsPath() in vite.config.ts",
        );
      return code.replace(original, replacement);
    },
  };
}

export default defineConfig(({ command }) => ({
  plugins: [react(), foliatePdfjsPath()],

  define: {
    // Benchmark tools: always in dev, and in builds made with VITE_BENCH=1
    // (an APK for a device that cannot reach the dev server).
    __BENCH_ENABLED__: JSON.stringify(
      command === "serve" || process.env.VITE_BENCH === "1",
    ),
  },

  resolve: {
    alias: {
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
    include: ["src/**/*.test.{ts,tsx}", "scripts/**/*.test.ts"],
  },
}));
