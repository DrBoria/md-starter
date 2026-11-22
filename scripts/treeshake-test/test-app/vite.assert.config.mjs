import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { defineConfig } from "vite";

const root = fileURLToPath(new URL(".", import.meta.url));

/**
 * Collects every module the bundler actually resolved into the graph and writes
 * it next to the bundle. This is the authoritative "what survived tree
 * shaking" signal — independent of minified identifiers and of comment
 * preservation.
 */
const moduleList = () => {
  const ids = new Set();
  return {
    name: "treeshake-module-list",
    transform(_code, id) {
      ids.add(id.split("?")[0]);
      return null;
    },
    writeBundle(options) {
      const outDir = options.dir ?? path.join(root, "dist");
      fs.mkdirSync(outDir, { recursive: true });
      fs.writeFileSync(
        path.join(outDir, "modules.json"),
        JSON.stringify([...ids].sort(), null, 2),
      );
    },
  };
};

/**
 * Library-consumption build used for the tree-shaking assertions.
 *
 * The consumer installs `@md/*` from packed tarballs (an external install, not
 * a workspace link) and imports two entry modules. React, react-dom and
 * styled-components are the packages' *peers*, so they are external — exactly
 * what a real consumer bundle does. They must therefore never be inlined.
 *
 *   TS_ENTRY   entry-a | entry-b
 *   TS_OUT     output directory (defaults to dist-assert-<entry>)
 *   TS_MINIFY  "1" to also produce a minified bundle for size reporting
 */
export default defineConfig(() => {
  const entry = process.env.TS_ENTRY ?? "entry-a";
  const minify = process.env.TS_MINIFY === "1";
  const outDir =
    process.env.TS_OUT ?? `dist-assert-${entry}${minify ? "-min" : ""}`;

  return {
    root,
    logLevel: "warn",
    plugins: [moduleList()],
    build: {
      outDir,
      emptyOutDir: true,
      // `true` uses Vite's bundled minifier (oxc) — `"esbuild"` is deprecated
      // in Vite 8 and would need esbuild installed separately. The unminified
      // build is what the content-level assertions run against.
      minify: minify ? true : false,
      sourcemap: false,
      lib: {
        entry: `src/${entry}.tsx`,
        formats: ["es"],
        fileName: () => `${entry}.js`,
      },
      rolldownOptions: {
        external: [
          /^react($|\/)/,
          /^react-dom($|\/)/,
          /^styled-components($|\/)/,
        ],
        treeshake: true,
      },
    },
  };
});
