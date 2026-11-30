"use strict";

// THE SCAN SCOPE OF THIS REPOSITORY — stated here, in the repository's own ESLint
// config, and nowhere else.
//
// One list, four readers, no second copy: this file's global `ignores` (what ESLint
// skips), the same entries as the architecture rule's `ignores` option plus a flat
// `{ ignores }` block in front of it (below, via `fa.configs.with`), the CLI run's
// `--ignore` flags (`scripts/fa.mjs`), and the warm script's fa step (which spawns
// that CLI script). A lint run and a scan run skip the same files by construction.
//
// The entries: the deployable apps, the platform packages only they consume, the
// tooling scripts, every JS file (the sources here are TypeScript — a `.js`, `.cjs`
// or `.mjs` is a config or a build artifact, not contract code), and the generated
// output and working folders.
const REPOSITORY_IGNORE = [
	"apps/**",
	"packages/api/**",
	"packages/native/**",
	"packages/vscode-extension-devtool-mcp/**", // a separate project of its own: its own architecture.yaml, not linted here
	"packages/cli/**",
	"packages/infrastructure/**",
	"packages/stylelint/**",
	"scripts/**",
	"**/*.js",
	"**/*.cjs",
	"**/*.mjs",
	"**/dist/**",
	"**/build/**",
	"**/out/**",
	"**/coverage/**",
	"**/.next/**",
	"**/.keystone/**",
	"**/.vscode-test/**",
	".artifacts/**",
	".turbo/**",
	".changeset/**",
	".agent/**",
	"reports/**",
	"screenshots/**",
];

// The four products, as ESLint rules, over the whole workspace in ONE process: each
// builds a repo-wide state (the architecture's ts-morph project, the three
// self-maintained catalogues) that would be rebuilt once per package config, and in
// overview mode they would race each other on the same output files.
const fa = require("@md-code/follow-architecture");
const { products } = require("@md-code/config/eslint");

// ONE switch for the four overview pages. It lives in the rule options below, i.e.
// in the ESLint config, so it is part of the task hash: `lint:products` and
// `lint:products:overview` are different tasks with different caches.
const OVERVIEW = process.env.LINT_OVERVIEW === "1";
const overviewDir = OVERVIEW ? "reports" : false;

// The ONE index of this repository, named once. It is not derived from the reports folder
// above: `.turbo/md-code/file-index.jsonl` is the file `pnpm index:warm` has been writing
// for this repository all along (952 MB of it), and a config change that quietly moved the
// tools to `reports/index/...` would make every file report "index is not built" until the
// whole workspace was warmed again. One name, all four rules, the warm script, and the
// CLIs that read this file — a difference between any two of them is a workspace that
// never gets warm.
const INDEX_PATH = ".turbo/md-code/file-index.jsonl";

// The three uniqueness rules must be THIS workspace's builds. `pnpm index:warm`
// warms `.turbo/md-code/file-index.jsonl` with the packages in this tree, and a
// record answers only the tool build whose fingerprint wrote it; the config
// package's `products.configure` loads the PUBLISHED copies of the three tools
// (its dependencies are registry versions, which is what a consumer gets), and
// those never match a warm written here — every file would report "uniqueness
// index is not built". So the rules and options still come from the config
// package, and the plugin objects come from here: a monorepo running its own
// tools, which a consumer of the published package never needs to say.
const workspaceTools = {
	"md-code-utils": require("./packages/utils-uniqueness"),
	"md-code-entities": require("./packages/entities-uniqueness"),
	"md-code-components": require("./packages/component-uniqueness"),
};

const config = [
	// The scope, as ESLint sees it.
	{ ignores: REPOSITORY_IGNORE },
	// The architecture rule: the tool's own config block, with THIS repository's
	// options — its scope, its index, its overview page.
	...fa.configs.with({
		ignores: REPOSITORY_IGNORE,
		indexPath: INDEX_PATH,
		overview: OVERVIEW ? "reports/architecture-overview.html" : false,
	}),
	// The three uniqueness products, wired by the config package that documents the
	// seam (`products.configure`) — the folders are this repository's, and the
	// plugins are this workspace's builds (see `workspaceTools`).
	...products
		.configure({
			root: __dirname,
			utilsFolder: ["packages/utils"],
			componentsFolder: ["packages/components/atoms", "packages/components/molecules", "packages/sections"],
			entitiesRoots: ["."],
			exportDir: "reports",
			// The catalogues go to `reports/`, the index does not: see `INDEX_PATH`.
			indexPath: INDEX_PATH,
			overview: overviewDir,
		})
		.map((block) => ({ ...block, plugins: { ...block.plugins, ...workspaceTools } })),
];

// `scripts/fa.mjs` and the fa step of `scripts/index-warm.mjs` read the scope from
// here: the array is the lint config, the `.ignores` property is the same list for
// the CLI.
module.exports = config;
module.exports.ignores = REPOSITORY_IGNORE;
