#!/usr/bin/env node
// Runs the architecture scan with the repository's scan scope as `--ignore` flags.
//
// The scope is NOT stated here: it is the `ignores` list of this repository's own
// ESLint config (`eslint.config.cjs`), read out of the array that file exports. One
// list, one home — a lint run and a scan run skip the same files by construction.
//
// A spawn with an argv array, not a shell line: the globs contain `**` and `*`,
// which a shell would expand before the CLI ever saw them.
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

// The array is the lint config; its `ignores` property is the same list for the CLI.
const scope = createRequire(import.meta.url)("../eslint.config.cjs").ignores;
const bin = "packages/follow-architecture/dist/bin/follow-architecture.js";
const ignoreFlags = scope.flatMap((glob) => ["--ignore", glob]);
const passthrough = process.argv.slice(2);
const run = spawnSync(process.execPath, [bin, "--config", "architecture.yaml", "--index", "off", ...ignoreFlags, ...passthrough], { stdio: "inherit" });
process.exit(run.status ?? 1);
