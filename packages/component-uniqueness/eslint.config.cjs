// The tool's own self-scan. Its engine is linted against the REPO-ROOT
// `architecture.yaml`, so the `component-uniqueness` node declares where its
// contracts, barrels and report UI may live. The shared config is required by
// path (not the `@md/eslint` package name) so resolution never depends on how
// pnpm hoists workspace links. This package has no `architecture.yaml` of its
// own, so the rule's findRepoRoot walks up to the root file and nothing shadows
// it. The `tests/` folder holds fixture eslint configs of its own — those are
// inputs the tool reads, not code this package runs.
const architectureConfig = require("../eslint/architecture.js");
// No base/next config in this package supplies a parser, so the engine's TS
// syntax needs one before the architecture rule can run on it.
const tsParser = require("@typescript-eslint/parser");

// The `tests/duplicates/` and `tests/NOT_duplicates/` folders are FIXTURES: they
// are the deliberately messy / deliberately-identical sample code the scanners
// READ as input (`tests/cli.test.ts` passes them as `--roots` / `--app-roots`).
// The two `tests/eslint.config*.js` files are fixture configs the tool reads the
// same way. None of it is code this package runs, so none is linted as source.
// Every `*.test.ts` stays linted.
module.exports = [
  {
    ignores: [
      "dist/**",
      "node_modules/**",
      "reports/**",
      "tests/duplicates/**",
      "tests/NOT_duplicates/**",
      "tests/eslint.config*.js",
    ],
  },
  { files: ["**/*.ts", "**/*.tsx"], languageOptions: { parser: tsParser } },
  ...architectureConfig,
];
