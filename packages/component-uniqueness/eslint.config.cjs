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

// `tests/**` is ignored ENTIRELY, matching the follow-architecture engine's own
// `eslint.config.mjs` (FA precedent). The `tests/duplicates/` and
// `tests/NOT_duplicates/` folders are FIXTURES — deliberately messy /
// deliberately-identical sample code the scanners READ as input — the two
// `tests/eslint.config*.js` files are fixture configs read the same way, and the
// `*.test.ts` files load the CJS `dist/` through `createRequire`, like FA's. The
// tests RUN via vitest; they are not package source, so they are not linted.
module.exports = [
  {
    ignores: ["dist/**", "node_modules/**", "reports/**", "tests/**"],
  },
  { files: ["**/*.ts", "**/*.tsx"], languageOptions: { parser: tsParser } },
  ...architectureConfig,
];
