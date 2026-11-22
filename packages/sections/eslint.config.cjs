const reactConfig = require("@md/eslint/next");
const architectureConfig = require("@md/eslint/architecture");

module.exports = [
  ...reactConfig,
  {
    // Both build/test configs are outside the typed lint project
    // (`tsconfig.json` excludes them), so they must not be fed to the
    // type-aware parser.
    ignores: ["vite.config.ts", "vitest.config.ts"],
  },
  // The architecture rule reads the repo-root `architecture.yaml` (the rule
  // walks up from each linted file to find it), so this package is checked
  // against the same nodes/roles as `packages/styles` — the `sections` node
  // declares every role its files may hold.
  ...architectureConfig,
];
