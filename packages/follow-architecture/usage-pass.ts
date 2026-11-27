"use strict";

// THE PASS THAT ASKS THE CHECKER. `references` and `implementations` are the only
// facts a file's record cannot get from its own syntax: who calls a name is a
// statement about every other file. Asking them while a chunk of the zone is being
// read would answer "nobody" for a helper the rest of the repo calls — so they are
// asked once, here, on ONE project over the whole repository, and the answers are
// stored by position in the index (`fa-usage`). The checks then read a number
// instead of opening a project to ask a question the run has already answered.
//
// The project is the same one every other whole-repo question uses
// (`wholeRepoProject` → `openProject`): a second configuration would give the
// checker different answers than the reference path, and the reference path is
// what a run without an index answers with.

import { beginNotices } from "./report/notices";
import { needsUsage } from "./pipeline-facts";
import { usageMode } from "./usage-mode";
import { keepUsage, recordAt, type Index, type Usage, type UsageAnswer } from "./fa-index";
import { isExported } from "./entities/ast/tree";
import { repoRelative } from "./entities/ast/file";
import { releaseFile } from "./release-file";
import { usageFact } from "./entities/ast/usage";
import { sweep as buildSweep, type Sweep } from "./usage-sweep";
import { wholeRepoProject } from "./scan-run";
import type { RunArgs } from "./index-run";
import type { Candidate } from "./entities/facts";
import type { Node, SourceFile, ts } from "ts-morph";

type UsageArgs = {
	run: RunArgs;
	index: Index;
	// The files this run read again: their records carry no answer yet.
	zone: ReadonlySet<string>;
	absOf: ReadonlyMap<string, string>;
};

// The walk answers most names; the exact question stays for the shapes it cannot
// attribute and for an interface (whose `implementations` nobody else asks).
type Ask = { walk: Sweep; checker: ts.TypeChecker; root: string } | null;

type UsageStats = {
	// Files the pass asked about, and the names it stored an answer for.
	files: number;
	asked: number;
	// Answers that are NOT null — the ones a rule can read.
	answered: number;
};

// One declaration's answer, or null when the checker had nothing to add: a name
// that is not published keeps the `null` the record already carries, and storing
// that would be a second copy of the same silence.
//
// The count comes from the one-pass sweep (`usage-sweep`), which answers for every
// name the same way the language service does; a shape the sweep cannot attribute
// (`null`) is asked exactly, as before. Both are asked through the same project,
// so an answer does not depend on which of the two produced it.
const answerOf = (candidate: Candidate, sf: SourceFile, relOf: (p: string) => string, ask: Ask): UsageAnswer | null => {
	if (candidate.at === undefined || candidate.len === undefined) return null;
	const node = sf.getDescendantAtStartWithWidth(candidate.at, candidate.len);
	if (node === null || node === undefined) return null;
	const exported = isExported(node);
	const swept = maySweep(node, exported, ask) ? sweptOf(node, sf, candidate, ask) : null;
	if (swept !== null) return swept;
	const answer = usageFact(node, sf, { exported, relOf });
	if (answer.references === null && answer.implementations === null) return null;

	return { references: answer.references, implementations: answer.implementations };
};

// A name that is not published has no answer at all (`usageFact` says so), and a
// rule reads `null` as "unknown", not as "nobody": the sweep counts uses of every
// name, so it must not answer for one of those. An interface keeps the exact path
// because `implementations` is a question only it raises.
const maySweep = (node: Node, exported: boolean, ask: Ask): ask is NonNullable<Ask> =>
	ask !== null && exported && node.getKindName() !== "InterfaceDeclaration";

// The sweep's answer for one declaration, as the record stores it. `implementations`
// is a separate question (`getImplementations`) that only an interface raises, and
// the caller sends an interface down the exact path.
const sweptOf = (node: Node, sf: SourceFile, candidate: Candidate, ask: Ask): UsageAnswer | null => {
	if (candidate.name === undefined || candidate.name === null) return null;
	// The declaration's own symbol: `getSymbolAtLocation` answers for a name token,
	// not for the declaration that holds it.
	const symbol = node.getSymbol()?.compilerSymbol;
	if (symbol === undefined) return null;
	const rel = repoRelative(sf.getFilePath(), ask.root) ?? sf.getBaseName();
	const references = ask.walk.references(symbol, rel, candidate.name);
	if (references === null) return null;

	return { references, implementations: null };
};

// Every name of one file the checker can be asked about: the answers are keyed by
// the declaration's start, which is what the record keeps and what a later check
// looks a candidate up by.
const counted = (
	candidates: readonly Candidate[],
	sf: SourceFile,
	repoRoot: string,
	ask: Ask = null,
): Usage & { asked: number; answered: number } => {
	const capture = beginNotices();
	const { answers, asked, answered } = answersOf(candidates, sf, repoRoot, ask);

	return { answers, notices: capture.end(), asked, answered };
};

const answersOf = (
	candidates: readonly Candidate[],
	sf: SourceFile,
	repoRoot: string,
	ask: Ask,
): { answers: Record<string, UsageAnswer>; asked: number; answered: number } => {
	const relOf = (p: string): string => repoRelative(p, repoRoot) ?? p;
	const answers: Record<string, UsageAnswer> = {};
	let asked = 0;
	let answered = 0;
	for (const candidate of candidates) {
		const answer = answerOf(candidate, sf, relOf, ask);
		asked += 1;
		if (answer === null || candidate.at === undefined) continue;
		answers[String(candidate.at)] = answer;
		answered += 1;
	}

	return { answers, asked, answered };
};

// The same answers for ONE file whose syntax the caller already holds: the plain
// path (`pipeline.checkFile`, and a file outside the scan scope) has the file open
// and asks the checker right there, exactly as before the pass existed.
const usageFor = (sf: SourceFile, candidates: readonly Candidate[], repoRoot: string): Usage => {
	const capture = beginNotices();
	const { answers } = answersOf(candidates, sf, repoRoot, null);

	return { answers, notices: capture.end() };
};

// The pass itself: one project, one open per file, one write per chunk. The
// file's syntax is given back as its answers are taken (`releaseFile`), so what
// the pass holds is the program, never the tree of every file it walked.
const runUsagePass = (args: UsageArgs): UsageStats => {
	const { run, index, zone, absOf } = args;
	const stats: UsageStats = { files: 0, asked: 0, answered: 0 };
	if (zone.size === 0 || !needsUsage(run.arch)) return stats;
	// `usage: index` answered at extraction (`usageFromIndex`), where no project was
	// needed: opening one now would be the whole-repo parse this mode exists to skip.
	if (usageMode() === "index") return stats;
	const repoRoot = run.arch.repoRoot ?? ".";
	const project = wholeRepoProject();
	const program = project.getProgram().compilerObject;
	const ask: Ask = { walk: buildSweep(program, repoRoot), checker: program.getTypeChecker(), root: repoRoot };
	for (const rel of zone) {
		const abs = absOf.get(rel);
		if (abs === undefined) continue;
		const record = recordAt(index, abs);
		const sf = project.getSourceFile(abs) ?? null;
		if (record === null || sf === null) continue;
		const { answers, notices, asked, answered } = counted(record.candidates, sf, repoRoot, ask);
		stats.files += 1;
		stats.asked += asked;
		stats.answered += answered;
		keepUsage(index, abs, { answers, notices });
		releaseFile(sf);
	}

	return stats;
};

// The project the pass used is the one the checks would open anyway, so it is NOT
// closed here: two parses of the repo for one answer is exactly what the run is
// trying to stop paying.

export { runUsagePass, usageFor };
export type { UsageStats };
