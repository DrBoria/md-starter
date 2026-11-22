const reactConfig = require("@md/eslint/next");

module.exports = [
  ...reactConfig,
  {
    ignores: ["vite.config.ts"],
  },
];
