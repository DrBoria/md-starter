// The architecture rule, wired once for every package that extends this config.
// `packages/styles/README.md` is the styles contract; the repo-root
// `architecture.yaml` is its enforcement (the STYLES block). The rule scans the
// repository itself, so it carries its own skip list — ESLint's `ignores` only
// stops files from being linted, it does not feed a rule option.
const path = require("node:path");
const followArchitecture = require("@md-code/follow-architecture");

// The repo root is where architecture.yaml lives: two levels above this package
// (packages/eslint → packages → root). Resolved from __dirname so the config
// behaves the same no matter which directory the ESLint server was started from.
const repoRoot = path.resolve(__dirname, "..", "..");

const ARCH_IGNORED_DIRS = ["node_modules", "dist", ".next", ".keystone", "reports", ".turbo", "out", "build", "coverage"];

module.exports = [
  {
    files: ["**/*.ts", "**/*.tsx"],
    plugins: { "md-code": followArchitecture },
    rules: {
      "md-code/follow-architecture": [
        "error",
        {
          config: path.join(repoRoot, "architecture.yaml"),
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
