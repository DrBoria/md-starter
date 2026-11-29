"use strict";

// The ESLint rule itself: anchor the run on the file being linted, load the
// repo's state once, check the file, and report. The scan scope, the report
// accumulation and the option schema live in their own modules; this module
// only wires them to ESLint's contract.

import * as fs from "node:fs";
import * as path from "node:path";
import { minimatch } from "minimatch";
import { checkIndexed } from "./index-run";
import { needsUsage } from "./pipeline-facts";
import { primeUsageIndex } from "./usage-index";
import { setUsageMode, usageMode, usageModeOf } from "./usage-mode";
import { DEFAULT_IGNORE_DIRS } from "./utils/pattern";
import { renderConfigError } from "./report/cli-report";
import { isConfigError } from "./report/config-error-guard";
import { findRepoRoot, getRuleState, indexVerdict, type RuleState } from "./config-state";
import { requestWarm } from "@md-code/utils/node/index-warm";
import { openRun } from "./scan-run";
import { DEFAULT_EXPORT_PATH, reportFor, recordFindings } from "./config-report";
import { RULE_SCHEMA, optionsOf, type RuleOptions } from "./config-options";
import { fieldOf } from "./utils/field";
import type { Finding } from "./entities/findings";
import type { Arch } from "./entities/architecture";

// The slice of ESLint's rule context this rule reads.
type RuleContext = {
	options: (string | RuleOptions)[];
	filename?: string;
	getFilename: () => string;
	// ESLint hands the rule the TEXT it was asked to lint — the editor's buffer on
	// an unsaved change, not necessarily the file on disk. `sourceCode` is the
	// current spelling, `getSourceCode` the older one; both are optional here so the
	// rule keeps working with a context that carries neither.
	sourceCode?: { text?: string };
	getSourceCode?: () => { text?: string } | undefined;
	report: (descriptor: {
		node?: FieldValueNode;
		message: string;
		loc?: { start: { line: number; column: number }; end: { line: number; column: number } };
	}) => void;
};
type FieldValueNode = Record<string, never>;

// Is this file outside the scan scope? Scan scope (exts, ignore dirs, ignore
// globs) comes ONLY from the tool: its defaults + the ESLint rule options. The
// architecture yaml must not carry it — it describes the code, not how to scan it.
const skipped = (rel: string, opts: RuleOptions): boolean => {
	const ignoreDirs = [...new Set([...DEFAULT_IGNORE_DIRS, ...(opts.ignoreDirs ?? [])])];
	if (ignoreDirs.some((d) => rel === d || rel.startsWith(`${d}/`))) return true;
	// `dot: true` — the same resolution `collectFiles` uses for the walk: the scope
	// globs name dot folders and dot files too (`apps/**`, `**/*.js`), and a rule
	// that skipped a different half of the tree than the scan would be a second scope.
	if ((opts.ignores ?? []).some((g) => minimatch(rel, g, { dot: true }))) return true;

	return Boolean(opts.include?.length) && !opts.include.some((g) => minimatch(rel, g));
};

// A broken config is the reader's to fix, and they fix it in an editor — so it
// is REPORTED as one error on the file being linted, in the same words the CLI
// prints. Throwing instead buried the sentence in an ESLint stack trace. A
// crash of the engine itself is not a sentence and is left to throw.
const stateOrReport = (
	repoRoot: string,
	opts: RuleOptions,
	context: RuleContext,
): RuleState | { Program: (node: FieldValueNode) => void } => {
	try {
		return getRuleState(repoRoot, opts);
	} catch (error) {
		const e = error instanceof Error ? error : new Error(String(error));
		if (!isConfigError(e)) throw error;
		const message = renderConfigError(e);

		return { Program: (node) => context.report({ node, message }) };
	}
};

// The one message a cold workspace gets, on the file in front of the reader: line 1, no
// range, so it can never be read as a finding about a declaration. The words are the
// sibling rules' words on purpose — one cause, one sentence, whichever rule says it.
const COLD_MESSAGE =
	"the architecture index is not built or is out of date for this workspace; run `pnpm index:warm` — this file is not checked until then";

// The cold answer: report the file as unchecked and ask for the one background warm of
// this workspace. `warmIndex: false` is the documented way out; `requestWarm` is itself
// the guard (one spawn per process, one run per workspace, a lock file), so a rule may
// ask on every cold file.
const coldAnswer = (repoRoot: string, opts: RuleOptions, context: RuleContext): Record<string, (node: FieldValueNode) => void> => {
	if (opts.warmIndex !== false)
		requestWarm({ root: repoRoot, script: path.join(repoRoot, "scripts", "index-warm.mjs"), label: "workspace" });

	return {
		Program: (node) =>
			context.report({
				node,
				message: COLD_MESSAGE,
				loc: { start: { line: 1, column: 0 }, end: { line: 1, column: 0 } },
			}),
	};
};

// One finding → one ESLint report. `fix` is human-readable instruction text
// (how to resolve the finding), not an ESLint auto-fix patch — so it is
// appended to the message, which is what surfaces in lint output and drives
// agent-driven fixes.
const reportFinding = (f: Finding, context: RuleContext): void => {
	const message = fieldOf(f, "message");
	const fix = fieldOf(f, "fix");
	const line = Number(fieldOf(f, "pos.line") ?? 1);
	const column = Number(fieldOf(f, "pos.column") ?? 1);
	context.report({
		message: fix ? `${message}\n\nHow to fix: ${fix}` : String(message),
		loc: { start: { line, column: column - 1 }, end: { line, column } },
	});
};

// The text ESLint is linting, or null when the context cannot say. A buffer and a
// file that agree are the file: only a real difference is worth a second reading.
const bufferText = (context: RuleContext): string | null => {
	const text = context.sourceCode?.text ?? context.getSourceCode?.()?.text;

	return typeof text === "string" && text.length > 0 ? text : null;
};

// The buffer, when it says something the file on disk does not. The index keeps
// what the disk said, so a buffer is checked but never written back: the record of
// an unsaved file would answer for a version nobody can see.
const bufferOf = (filePath: string, text: string | null): string | null => {
	if (text === null) return null;
	try {
		return fs.readFileSync(filePath, "utf8") === text ? null : text;
	} catch {
		return text;
	}
};

// Who answers `references` for this validation — the checker, unless the options
// ask for the occurrence index, which needs the repo's name counts before the file
// is read (and then never opens a project to ask the checker).
const startUsage = (opts: RuleOptions, arch: Arch, repoRoot: string, repoFiles: string[]): void => {
	setUsageMode(usageModeOf(opts.usage));
	if (usageMode() === "index" && needsUsage(arch)) primeUsageIndex(repoRoot, repoFiles);
};

// What the rule answers before it builds any state, or `null` when the check goes on.
// THE COLD CHECK lives here because it must come before anything walks or parses: an
// index that cannot answer must never be built inside the editor's ESLint server (see
// `indexVerdict`). Reporting the file as unchecked and asking for a background warm is
// the whole answer — no scan, no project, and nothing written. An `indexPath: false`
// run is `off` there and takes the in-process path it always took.
const earlyAnswer = (
	repoRoot: string,
	opts: RuleOptions,
	rel: string,
	context: RuleContext,
): Record<string, (node: FieldValueNode) => void> | null => {
	if (skipped(rel, opts)) return {};
	// `config-error` falls through on purpose: `stateOrReport` renders it below, in the
	// same words the command line prints.
	if (indexVerdict(repoRoot, opts, rel).state === "cold") return coldAnswer(repoRoot, opts, context);

	return null;
};

const create = (context: RuleContext): Record<string, (node: FieldValueNode) => void> => {
	const opts = optionsOf(context.options[0]);
	const filePath = context.filename ?? context.getFilename();
	// Anchor on the file, not on cwd: the ESLint server's cwd can be any ancestor
	// directory, while the architecture file sits at the repo root. A named
	// config file is the anchor; the default names are the fallback.
	const namedConfig = typeof opts.config === "string" ? path.basename(opts.config) : null;
	const repoRoot = findRepoRoot(path.dirname(filePath), namedConfig);
	const rel = path.relative(repoRoot, filePath).split(path.sep).join("/");
	const early = earlyAnswer(repoRoot, opts, rel, context);
	if (early !== null) return early;
	const state = stateOrReport(repoRoot, opts, context);
	if ("Program" in state) return state;
	const { arch, scanned, repoFiles, dedupe, index } = state;
	// Make this repo the current run: the pipeline asks `scan-run` for the shards
	// its per-file work reads, and lint sessions interleave repos.
	openRun({ repoRoot, arch, absFiles: scanned });
	// The index answers for this file when it has a fresh record; otherwise the file
	// is read in a project of its own closure. Nothing here writes the index: the
	// answer was derived in a project this run built, and the CLI's runs must be the
	// only writers (see `checkIndexed`).
	// `dedupe` exists to keep ONE validation from reporting the same thing twice; a
	// session that keeps it across validations would swallow the second report of an
	// unchanged file, so it starts empty here — per validation, not per process.
	dedupe.clear();
	startUsage(opts, arch, repoRoot, repoFiles);
	const findings = checkIndexed(filePath, { arch, repoFiles, dedupe, index }, bufferOf(filePath, bufferText(context)));
	// The report is the run's, not the file's: accumulate, write on the way out,
	// into `exportPath`. `false` disables the file and leaves the findings to
	// ESLint only.
	const exportPath = opts.exportPath === false ? null : (opts.exportPath ?? DEFAULT_EXPORT_PATH);
	if (exportPath) {
		const architecturePath = typeof opts.config === "string" ? path.resolve(repoRoot, opts.config) : null;
		recordFindings(reportFor(repoRoot, exportPath, state, architecturePath), rel, findings);
	}
	for (const f of findings) reportFinding(f, context);

	return {};
};

const rule = {
	meta: {
		type: "problem",
		docs: { description: "Enforces the architecture defined in architecture.yaml (or architecture.json)" },
		schema: RULE_SCHEMA,
	},
	create,
};

export { rule };
