const reactConfig = require("@md/eslint/next");
const architectureConfig = require("@md/eslint/architecture");

module.exports = [
  ...reactConfig,
  {
    ignores: ["vite.config.ts"],
  },
  // The architecture rule reads the repo-root `architecture.yaml` (the rule
  // walks up from each linted file to find it), so this package is checked
  // against the same nodes/roles as `packages/styles` — the `sections` node
  // declares every role its files may hold.
  ...architectureConfig,
];
