// The architecture rule, wired once for every package that extends this config.
// `packages/styles/README.md` is the styles contract; the repo-root
// `architecture.yaml` is its enforcement (the STYLES block). The rule scans the
// repository itself, so it carries its own skip list — ESLint's `ignores` only
// stops files from being linted, it does not feed a rule option.
const followArchitecture = require("@md-code/follow-architecture");

// `architecture.yaml` is named RELATIVE to the project root on purpose. The rule
// walks up from each linted file to find that file (its `findRepoRoot`), so the
// same config works in this monorepo (root two levels above `packages/eslint`)
// and in any consumer app that installs `@md/eslint` from the registry — there
// the package lives in `node_modules/@md/eslint`, and `__dirname` says nothing
// about where the consumer's architecture.yaml is.
const ARCH_CONFIG_FILE = "architecture.yaml";

// Scan scope for the architecture rule. The rule builds a ts-morph project from
// every file it finds, so anything that is not project source must be skipped
// or a single lint run pays for thousands of generated declaration files.
// The trailing entries are build/test artifacts, not project code:
// `.artifacts` (packed tarballs + their `.d.ts`), `screenshots` (capture
// tooling and its installed test app), `.agent`, `.changeset` and `.github`
// (tooling/config, no source under the architecture contract).
const ARCH_IGNORED_DIRS = [
  "node_modules",
  "dist",
  ".next",
  ".keystone",
  "reports",
  ".turbo",
  "out",
  "build",
  "coverage",
  ".artifacts",
  "screenshots",
  ".agent",
  ".changeset",
  ".github",
];

module.exports = [
  {
    files: ["**/*.ts", "**/*.tsx"],
    plugins: { "md-code": followArchitecture },
    rules: {
      "md-code/follow-architecture": [
        "error",
        {
          config: ARCH_CONFIG_FILE,
          ignoreDirs: ARCH_IGNORED_DIRS,
          // The overview HTML is opt-in: ARCH_OVERVIEW=1 pnpm lint.
          exportPath: process.env.ARCH_OVERVIEW
            ? process.env.ARCH_OVERVIEW === "1"
              ? "reports/architecture-overview.html"
              : process.env.ARCH_OVERVIEW
            : false,
        },
      ],
    },
  },
];
