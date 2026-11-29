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

// Scan scope for the architecture rule: the folders the tool never scans. The
// list is FA's own (`@md-code/follow-architecture/ignore`), so the rule and the
// CLI look at the same files — a second copy here would be a second scan scope,
// and a lint run paid for files a scan run skips. The rule ADDS `ignoreDirs` to
// that list, so this option states the contract instead of restating it.
const { IGNORE_DIRS: ARCH_IGNORED_DIRS, IGNORE_PATHS: ARCH_IGNORED_PATHS } = require("@md-code/follow-architecture/ignore.js");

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
					// The same list, for paths: the apps, the platform packages and the
					// tooling scripts are outside the contract, so the rule stays silent
					// on them even where ESLint still hands those files over.
					ignores: ARCH_IGNORED_PATHS,
					// The overview HTML is opt-in: `pnpm lint:overview`. The root script
					// runs the products pass with LINT_OVERVIEW=1, and the flag is part of
					// the turbo task hash, so a cached plain-lint result is never replayed
					// for an overview run.
					exportPath: process.env.LINT_OVERVIEW
						? process.env.LINT_OVERVIEW === "1"
							? "reports/architecture-overview.html"
							: process.env.LINT_OVERVIEW
						: false,
				},
			],
		},
	},
];
