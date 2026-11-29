// The canon has to be linted like the code that is compared against it. Without
// this file `packages/utils/**` was the one folder no config covered — the very
// folder `utils-uniqueness` scans as its reference set.
//
// Shared configs are required BY PATH, like every other package (see
// `packages/sections/eslint.config.cjs`): the devDependency on `@md-code/config` would
// otherwise close the turbo build graph into a cycle.
"use strict";

const baseConfig = require("@md-code/config/eslint/base");
const productsConfig = require("@md-code/config/eslint/products");

module.exports = [
  ...baseConfig,
  {
    // `tests/**` exercises the helpers with deliberately odd shapes; the build and
    // test configs are outside the typed lint project, so the type-aware parser
    // must not be handed them.
    ignores: [
      "dist/**",
      "node_modules/**",
      "reports/**",
      "tests/**",
      // Repo tooling, not shipped code: it lives outside the typed project.
      "scripts/**",
      "vite.config.ts",
      "vitest.config.ts",
    ],
  },
  {
    files: ["**/*.ts", "**/*.tsx"],
    // `base.js` asks for type information (`project: true`); this package keeps a
    // single project, so point the parser at it explicitly instead of letting it
    // guess from the cwd.
    languageOptions: {
      parserOptions: {
        project: ["./tsconfig.json"],
        tsconfigRootDir: __dirname,
      },
    },
  },
  ...productsConfig,
];
