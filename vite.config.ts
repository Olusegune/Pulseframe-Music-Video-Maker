/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
// @ts-expect-error type error without @types/node package
import process from "node:process";
const host = process.env.TAURI_DEV_HOST;

// https://vite.dev/config/
export default defineConfig(() => ({
  plugins: [react()],

  // Vitest runs the unit and component tests in src/__tests__. A component test that needs a DOM says so in its own file (`// @vitest-environment jsdom`);
  // the rest run in plain Node, which is faster. The browser tests in e2e/ belong to Playwright and are not Vitest's.
  test: {
    exclude: ["node_modules/**", "dist/**", "e2e/**", "src-tauri/**", "analysis/**"],
  },

  // The dev server's first scan for dependencies looks at every .html file under the project. The engine's virtual environment (analysis/.venv) holds thousands
  // of files, so name the app's own pages and nothing else: the page stays blank for a minute or more otherwise.
  optimizeDeps: { entries: ["index.html", "docshots.html"] },

  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  //
  // 1. prevent Vite from obscuring rust errors
  clearScreen: false,
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      // 3. tell Vite to ignore watching `src-tauri`
      ignored: ["**/src-tauri/**"],
    },
  },
}));
