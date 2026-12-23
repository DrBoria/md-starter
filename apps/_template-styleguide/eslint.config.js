const nextConfig = require("@md-code/config/eslint/next");

module.exports = [
  ...nextConfig,
  // Type-error PROOF files: `@ts-expect-error` is the point there, so this
  // folder — and only this folder — is exempt. Every other file lints fully.
  {
    ignores: ["**/TestingErrors/**"],
  },
  {
    files: ["**/*.ts", "**/*.tsx"],
    languageOptions: {
      parserOptions: {
        project: "./tsconfig.json",
      },
    },
    linterOptions: {
      reportUnusedDisableDirectives: false,
    },
    rules: {
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_" }],
    },
  },
];
