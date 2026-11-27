"use strict";

// Every message that is NOT about a verdict: what the run says when it cannot
// start (`no scan roots`), cannot read (`could not parse …`), cannot write
// (`catalog is out of date`) or genuinely broke (`the run failed for a reason
// that is not in the code`).
//
// They live beside the verdict wording for the same reason: the CLI must not
// hold a private copy of a sentence, and a message that appears both in the log
// and in the report has to read identically in both.
//
// `{placeholders}` are filled by the caller — the renderer never guesses.

const MESSAGES = Object.freeze({
	// ── Command line ────────────────────────────────────────────────────────
	optionValue: "{flag} requires a value{suffix}",
	optionInvalid: "{flag} {requirement}",
	unknownArgument: "unknown argument: {arg} (see --help)",

	// ── Preconditions ───────────────────────────────────────────────────────
	noScanRoots:
		"no scan roots: pass --roots <dir1>:<dir2> or set utilsFolder in the rule options (eslint.config.js / md-code-utils-uniqueness.config.js)",
	rootsMissing: "roots not found: {roots} — check utilsFolder in the rule options or pass --roots",
	noFilesFound: "no files found under {roots} (0 file(s) scanned) — check the folder, exts and ignoreDirs",
	repoRootConflict:
		"--repo-root {flag} conflicts with the rule root {config} from {configSource}; pass one of them",
	catalogStale: "catalog is out of date ({count} util(s) expected at {path}); regenerate it (node main.js)",

	// ── Files the run could not read ────────────────────────────────────────
	configUnreadable: "could not read {path}",
	parseFailed: "could not parse {path}: {reason}",
	parsePartsFailed: "could not parse parts of {path}: {reason}",
	noticeDetail: "{message}: {reason}",

	// ── Caches the run could not finish ─────────────────────────────────────
	catalogWriteFailed: "self-catalog: could not write {path}: {reason}",
	catalogBudget: "self-catalog: budget exhausted, catalog may be partially stale",
	indexWriteFailed: "file index: could not write {path}: {reason} — results are unaffected",
	// The records DID land: only the compaction the write triggered did not run, so the
	// file keeps the padding it carried. Saying "could not write" here would be a lie
	// about results the run then uses.
	indexCompactionDeferred: "file index: {path}: compaction deferred: {reason} — the file keeps its size",
	libRegistryUnavailable: "lib-registry: ts-morph/typescript unavailable: {reason}",
	libRegistryBudget: "lib-registry: budget exhausted, remaining libs will be parsed on the next lint",

	// ── The engine itself ───────────────────────────────────────────────────
	crash: "utils-uniqueness: the run failed for a reason that is not in the code\n{detail}",
});

export { MESSAGES };
