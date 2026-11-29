"use strict";

// THE SCAN SCOPE OF THE TOOL, for directories. One list, two callers: the CLI
// (`--ignore-dir` ADDS to it) and the ESLint rule (`ignoreDirs` ADDS to it), so
// a lint run and a scan run look at the same files — they used to disagree, and
// the rule's extra entries existed only because its scan was repo-wide.
//
// Every entry is a directory NAME, matched at any depth (see `walk`): generated
// output, installed dependencies and tooling/config folders, none of which is
// under the architecture contract. `utils/node/files` keeps dot-entries out by
// default; the dot folders that ARE scanned here (`.github`, `.changeset`, …)
// are listed precisely because the walk visits dot-entries for this tool.
const IGNORE_DIRS: readonly string[] = [
	"node_modules",
	".git",
	".vscode-test",
	"out",
	"dist",
	"build",
	"coverage",
	".next",
	".keystone",
	"reports",
	".turbo",
	".artifacts",
	"screenshots",
	".agent",
	".changeset",
	".github",
];

// THE SCAN SCOPE OF THE TOOL, for paths. `IGNORE_DIRS` above matches a NAME at
// any depth; this list names the repo-relative places that are not under the
// architecture contract yet: the deployable apps, the platform packages only
// those apps consume, the tooling scripts and the root config files. Paths and
// globs, not names, on purpose — `packages/native` is out of scope while
// `packages/follow-architecture/report/user-report/cli-report.ts` and
// `packages/follow-architecture/tests/cli/` are IN it, and a folder name cannot
// tell them apart.
//
// One list, three consumers: the CLI (`--ignore` ADDS to it), the ESLint rule
// (`ignores` ADDS to it) and the flat config's global `ignores` in
// `packages/eslint/base.js`. A scan, a lint run and the editor's server therefore
// see the same files. Every entry is a minimatch pattern against a path relative
// to the repo root.
const IGNORE_PATHS: readonly string[] = [
	"apps/**",
	"packages/api/**",
	"packages/native/**",
	"packages/cli/**",
	"packages/infrastructure/**",
	"packages/stylelint/**",
	"scripts/**",
	// Every JS file, at any depth: the repo's sources are TypeScript, so a `.js`,
	// `.cjs` or `.mjs` here is a config or a build artifact, not contract code. This
	// also covers the root configs (`eslint.config.mjs`, `*.config.js`).
	"**/*.js",
	"**/*.cjs",
	"**/*.mjs",
];

export { IGNORE_DIRS, IGNORE_PATHS };
