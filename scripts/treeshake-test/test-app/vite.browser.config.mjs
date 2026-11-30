import { fileURLToPath } from "node:url";

import { defineConfig } from "vite";

const root = fileURLToPath(new URL(".", import.meta.url));

/**
 * Browser build for the theme probe. Unlike the assertion build this one
 * bundles React (the browser has no import map), so it is only used to render
 * the fixture and read computed styles — never for size/absence assertions.
 */
export default defineConfig({
  root,
  base: "./",
  logLevel: "warn",
  build: {
    outDir: "dist-browser",
    emptyOutDir: true,
    minify: false,
    sourcemap: false,
  },
});
