// The shared configs are required by path (not the `@md-code/config` package name)
// so resolution never depends on how pnpm hoists workspace links, and so the
// devDependency on `@md-code/config` does not close the turbo build graph into a
// cycle (`@md-code/config` -> `follow-architecture` -> `styles`).
const baseConfig = require("@md-code/config/eslint/base");
// The architecture rule is NOT wired here: it builds one repo-wide state, so it
// runs once, over the whole workspace, from
// `packages/follow-architecture/eslint.products.config.mjs` (root `lint` /
// `lint:overview`). Wiring it per package meant one full scan per package.

module.exports = [
  ...baseConfig,
  {
    ignores: ["**/*.d.ts", "vite.config.ts"],
  },
  // Type-error PROOF files: `@ts-expect-error` is the point there, so this
  // folder — and only this folder — is exempt. Every other file lints fully.
  {
    ignores: ["**/TestingErrors/**"],
  },
];
