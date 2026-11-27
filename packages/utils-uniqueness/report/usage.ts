"use strict";

// The `--help` text. It lives in the report layer because it is READER output —
// the CLI parses flags, the report explains them.

const USAGE = Object.freeze([
	"Usage: utils-uniqueness [--roots a:b] [--out file] [--registry file] [--repo-root dir] [--check]",
	"  [--report [file.md]] [--overview [file.html]] [--app-roots a:b] [--files a.ts:b.ts]",
	"  [--ignore-dirs a:b] [--include a.ts:b.ts] [--thresholds dup:sim] [--parts] [--propose-utils]",
	"  [--config file] [--no-config] [--log file] [--min-cluster N] [--index file|off] [--index-only] [--verbose] [--quiet]",
	"",
	"  --overview [file]  write the interactive HTML page (diffs + decisions). Opt-in:",
	"                     a plain `eslint src` run never writes it. Default reports/utils-overview.html",
	"  --report [file]    write the markdown report. Default reports/utils-duplicates.md",
	"  --index [file]     shared file index the per-file parser facts are read from and written to.",
	"                     Default .turbo/md-code/file-index.jsonl under the repo root. `off` parses",
	"                     every file on every run",
	"  --index-only       fill the index section and the catalog, then exit: no matching,",
	"                     no reports. What a warm run (`pnpm index:warm`) calls",
	"",
	"Rule options (weights, thresholds, parts, include, ignoreDirs, utilsFolder) are read from the",
	"consumer's eslint.config.js (rule md-code/utils-uniqueness) or md-code-utils-uniqueness.config.js;",
	"--config points to a specific file, --no-config reads none of them. CLI flags override the config.",
	"",
	"Two roots, two jobs: the rule root (the `root` option, else the nearest root marker above the",
	"config file) anchors every path that comes FROM the config, --repo-root anchors every path that",
	"comes from a flag. A --repo-root that disagrees with the config root is an error, and so is a",
	"canon root that does not exist or holds no file: a run that cannot answer must never look clean.",
]);

export { USAGE };
