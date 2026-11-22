const reactConfig = require("@md/eslint/next");
const architectureConfig = require("@md/eslint/architecture");

module.exports = [
  ...reactConfig,
  {
    ignores: ["**/*.d.ts", "vite.config.ts"],
  },
  ...architectureConfig,
];
