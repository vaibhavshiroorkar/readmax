/// <reference types="vitest/config" />
import { fileURLToPath } from "node:url";
import process from "node:process";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Set by `tauri android dev` so the phone can reach the dev server over the network.
const host = process.env.TAURI_DEV_HOST;

export default defineConfig(({ command }) => ({
  plugins: [react()],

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
