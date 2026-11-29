// The PRODUCTS pass: the four md-code products, as ESLint rules, over the whole
// workspace — in ONE eslint process.
//
// Why one process instead of four per-package configs: each of these rules builds
// a repo-wide state (FA's ts-morph project, the three self-maintained catalogs).
// Fanned out over N package configs they rebuild that state N times (a full FA
// pass is ~22 min / ~13 GB) and, in overview mode, race each other on the same
// output file. Here the state is built once, every finding is reported exactly
// once, and the four overview HTMLs are written by this one process.
//
// Run from the repo root — the `lint:products*` scripts do `cd ../..` first.
// Every path below (`architecture.yaml`, the catalogs, the overviews) is resolved
// by the rules against `root`, which is this invocation's cwd: nothing here
// assumes this config file sits inside the scanned tree, so a consumer repo can
// point at it too.
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

const repoRoot = process.cwd();

// ONE switch for all four overviews. It lives in the rule options below, i.e. in
// the ESLint config, so it is part of the task hash: `lint:products` and
// `lint:products:overview` are different turbo tasks with different caches.
const OVERVIEW = process.env.LINT_OVERVIEW === "1";
const overviewPath = (file) => (OVERVIEW ? `reports/${file}` : false);

const tsParser = require("@typescript-eslint/parser");
const utilsUniqueness = require("@md-code/utils-uniqueness");
const entitiesUniqueness = require("@md-code/entities-uniqueness");
const componentUniqueness = require("@md-code/component-uniqueness");
// The architecture rule is wired exactly as every package used to wire it, from
// the shared config (`md-code/follow-architecture` + the repo-root yaml). It is
// the ONLY consumer of `packages/eslint/architecture.js` now — the per-package
// configs no longer carry it, which is why the rule is scanned once, not 7 times.
const architectureConfig = require("../eslint/architecture.js");

// Linted: workspace source only — and "workspace" is the SCAN scope, not a
// second opinion about it. `ignore.ts` owns both lists and this config only
// states them to ESLint: the directory names it never walks (`IGNORE_DIRS`) and
// the paths outside the contract (`IGNORE_PATHS` — the apps, the platform
// packages, every JS file). A copy here would be a second scope, and a lint run
// would pay for files a scan run skips.
//
// `tests/` is the one entry that is the products' own: those folders hold
// fixtures that are deliberately duplicated/misplaced (uu's `tests/duplicates`,
// eu's pair fixtures, FA's own sample projects) — they are INPUT to the
// products, not product code. Every product already skips test files by default
// (uu: `DEFAULT_TEST_EXCLUDES`); this is the same statement to ESLint.
const { IGNORE_DIRS, IGNORE_PATHS } = require("@md-code/follow-architecture/ignore.js");

const IGNORED = [...IGNORE_DIRS.map((name) => `**/${name}/**`), ...IGNORE_PATHS, "**/tests/**"];

// The scan scope of the old `scan` scripts, kept verbatim: utils live in
// `packages/utils`, components in the three UI layers, entities anywhere.
const UU_FOLDERS = ["packages/utils"];
const CU_FOLDERS = ["packages/components/atoms", "packages/components/molecules", "packages/sections"];

export default [
	{ ignores: IGNORED },
	...architectureConfig,
	{
		files: ["**/*.ts", "**/*.tsx"],
		// No type-aware parserOptions on purpose: these rules read the sources
		// themselves (their own extraction pass over the folders above), so
		// ESLint only has to PARSE the file in front of it. Building a program
		// per file would cost more than the rules themselves.
		languageOptions: {
			parser: tsParser,
			parserOptions: { ecmaVersion: "latest", sourceType: "module" },
		},
		plugins: {
			"md-code-utils": utilsUniqueness,
			"md-code-entities": entitiesUniqueness,
			"md-code-components": componentUniqueness,
		},
		rules: {
			"md-code-utils/utils-uniqueness": [
				"error",
				{
					root: repoRoot,
					utilsFolder: UU_FOLDERS,
					exportPath: "reports/utils-catalog.json",
					overviewPath: overviewPath("utils-overview.html"),
				},
			],
			"md-code-entities/entities-uniqueness": [
				"error",
				{
					root: repoRoot,
					roots: ["."],
					exportPath: "reports/entities-catalog.json",
					exclude: [],
					overviewPath: overviewPath("entities-overview.html"),
				},
			],
			"md-code-components/component-uniqueness": [
				"error",
				{
					root: repoRoot,
					componentsFolder: CU_FOLDERS,
					exportPath: "reports/component-catalog.json",
					overviewPath: overviewPath("component-overview.html"),
				},
			],
		},
	},
];
