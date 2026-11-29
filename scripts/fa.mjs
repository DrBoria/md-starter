#!/usr/bin/env node
// Runs the architecture scan with md-starter's scope as `--ignore` flags.
// A spawn with an argv array, not a shell line: the globs contain `**` and `*`,
// which a shell would expand before the CLI ever saw them.
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const { REPOSITORY_IGNORE } = createRequire(import.meta.url)("@md-code/config/eslint/scope.js");
const bin = "packages/follow-architecture/dist/bin/follow-architecture.js";
const scope = REPOSITORY_IGNORE.flatMap((glob) => ["--ignore", glob]);
const passthrough = process.argv.slice(2);
const run = spawnSync(process.execPath, [bin, "--config", "architecture.yaml", "--index", "off", ...scope, ...passthrough], { stdio: "inherit" });
process.exit(run.status ?? 1);
