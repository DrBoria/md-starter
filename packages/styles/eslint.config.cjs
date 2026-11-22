const baseConfig = require("@md/eslint/base");
const architectureConfig = require("@md/eslint/architecture");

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
  ...architectureConfig,
];
