// The shared configs are required by path (not the `@md-code/config` package name)
// so resolution never depends on how pnpm hoists workspace links, and so the
// devDependency on `@md-code/config` does not close the turbo build graph into a
// cycle (`@md-code/config` -> `follow-architecture` -> `sections`).
const reactConfig = require("@md-code/config/eslint/next");
const productsConfig = require("@md-code/config/eslint/products");
// The three uniqueness products run here too (required by path, like the shared
// configs above): they are what the editor shows, and they are cheap per package —
// each builds its catalogue once per process and writes it to a package-private
// path. The architecture rule is NOT wired here: it builds one repo-wide ts-morph
// state per process, so it runs once, over the whole workspace, from
// `packages/follow-architecture/eslint.products.config.mjs` (root `lint` /
// `lint:overview`).

module.exports = [
  ...reactConfig,
  {
    // Both build/test configs are outside the typed lint project
    // (`tsconfig.json` excludes them), so they must not be fed to the
    // type-aware parser.
    ignores: [
      "vite.config.ts",
      "vitest.config.ts",
      "dist/**",
      "build/**",
      "coverage/**",
      "node_modules/**",
      "reports/**",
    ],
  },
  ...productsConfig,
];
