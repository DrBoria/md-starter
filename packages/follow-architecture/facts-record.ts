"use strict";

// A FILE'S FACTS AS A RECORD. `extractFileFacts` is the only producer: it reads
// one file through the AST and returns DATA — numbers, strings, `{rel,start,
// end,line}` positions — plus the file's dependency list. Nothing in the record
// points back at a ts-morph node, a SourceFile, a Project or a closure, so the
// record survives a JSON round-trip and a run can hold one file's facts without
// holding its syntax.
//
// `checkRecord` is the other half: the checks (entity homes, unclassified,
// tree, rules) run on the record, not on the AST. Everything that can be
// answered from the data is answered here; the two questions that need the
// PROJECT are named at the point they are asked:
//   • `resolution` of a CSS template — it reads the expressions the template
//     quoted, so the template's node is restored by position (`restoreResolution`);
//   • the object literals a rule resolves against — materialised by position
//     (`objectsFor`), never held in the record.
// `references` / `implementations` are the CHECKER's answers, and they are
// DATA — but they are also the only answers that are statements about EVERY
// file, so they cannot be asked where the project holds one chunk. The extraction
// leaves them null; a pass of its own opens one project over the whole repo, asks
// them once per published name and stores the answers in the index (`fa-usage`);
// the checks then read a number instead of opening a project.

import * as path from "node:path";
import { createHash } from "node:crypto";
import type { Project, SourceFile } from "ts-morph";
import { collectFacts, needsUsage } from "./pipeline-facts";
import { usageFor } from "./usage-pass";
import { usageMode } from "./usage-mode";
import { classifyEntities } from "./code-entities/classify";
import { projectEntityIndex, entityScope, objectsFor, fileObjects } from "./code-entities/project";
import { checkTree } from "./entities/tree";
import { checkFinally } from "./nodes/finally";
import { checkRules } from "./rules";
import { findingFrom } from "./report/cli-report";
import { checkEntityHomes } from "./pipeline-entities";
import { checkUnclassified } from "./pipeline-unclassified";
import { restoreResolution, forgetResolutions } from "./css/index";
import { beginNotices, replayNotices } from "./report/notices";
import { beginObserved, endObserved } from "./report/observed";
import type { Arch, Rule, QueryFilter } from "./entities/architecture";
import type { Candidate, FileFacts, RecordObject } from "./entities/facts";
import type { Finding } from "./entities/findings";
import type { FileContext } from "./entities/context";
import { applyUsage, type Usage } from "./fa-values";
import type { SeenStore } from "./utils/seen";

// One file's facts, as data. `facts` is the file-level fact set; `candidates`
// are the pieces, kept beside it so the record serialises without every
// candidate embedding a copy of the whole file.
type FileRecord = {
	rel: string;
	// sha256 of the text the facts were read from — the thing a later step
	// compares instead of re-reading the file.
	hash: string;
	// The repo-relative files this file imports (`import`/`export … from`),
	// sorted and unique. A facts record is fresh only while its own file and
	// every dependency are unchanged.
	deps: string[];
	facts: FileFacts;
	candidates: Candidate[];
	// The object literals this file offers, as places (`objectsFor` turns one back
	// into a node): the project-wide object index is rebuilt from records, so it
	// must not need the syntax that produced them.
	objects: RecordObject[];
	// What could not be READ while this file was read or checked («the selector …
	// could not be read: …»). A notice is born while the file is read and the run
	// that answers from the record never reads it again, so the lines travel with
	// the record and are repeated when it is used.
	notices: string[];
};

// What one check layer produces, kept apart so a run can take one layer from the
// file index and recompute the others: the layers that read only the file's own
// facts, the lookalike question (which reads OTHER files), and everything after
// it. Concatenated, the three are exactly the order a check has always reported.
type Parts = { before: Finding[]; nodes: Finding[]; after: Finding[] };

// Does any filter name the project-wide `entity` scope (as a field or a
// `$entity.…` reference)? Only then is the project-wide classify pass worth
// running — a config that never asks for it pays nothing.

const filterNamesCodeEntity = (filter: QueryFilter): boolean => {
	if (typeof filter === "string") return filter.includes("$entity");
	if (Array.isArray(filter)) return filter.some(filterNamesCodeEntity);
	if (filter === null || typeof filter !== "object") return false;

	return Object.entries(filter).some(([key, value]) => key === "entity" || filterNamesCodeEntity(value));
};

const ruleNamesCodeEntity = (inv: Rule): boolean =>
	inv.when !== null && filterNamesCodeEntity(inv.when)
		? true
		: inv.infer.some(filterNamesCodeEntity) || inv.children.some(ruleNamesCodeEntity);

const namesCodeEntity = (invs: readonly Rule[]): boolean => invs.some(ruleNamesCodeEntity);

// The lazy `entity` scope: entity slug → the project-wide classified pieces.
// Defined as a getter so the whole-project scan runs only when a filter reads
// it, and memoised in the closure so it runs once per file.
const defineCodeEntity = (facts: object | null | undefined, build: () => Record<string, Candidate[]>): void => {
	if (!facts) return;
	let cached: Record<string, Candidate[]> | null = null;
	Object.defineProperty(facts, "entity", {
		enumerable: true,
		configurable: true,
		get: () => (cached ??= build()),
	});
};

// The files this one depends on: every import that resolved INSIDE the repo.
// An import of a library package resolves to nothing, which is exactly right —
// a library cannot change between two runs of this repo.
// Every in-repo module this file reads FROM: what it imports, and what it
// re-exports. A barrel's `export { x } from "./x"` is a real read — a change
// behind it changes this file, and a file that starts to use the barrel changes
// the files behind it. Without the re-export edges a dependency chain stops at
// the barrel and a reverse walk cannot reach what the barrel hides.
const depsOf = (facts: FileFacts, repoFiles: readonly string[]): string[] => {
	const known = new Set(repoFiles);
	// Only a resolved repo path is a dependency: an export's `from` also carries a
	// bare module name when resolution failed, and a name is not a file to watch.
	const links = [...facts.imports.map((entry) => entry.resolved), ...facts.exports.map((entry) => entry.from)];
	const inside = links.filter((link): link is string => typeof link === "string" && known.has(link));

	return [...new Set(inside)].sort();
};

const hashOf = (text: string): string => createHash("sha256").update(text).digest("hex");

// One file → its record. The AST is read once (the same collection the checks
// used to do inline); the file's syntax is released by `checkFile` after the
// checks, so a run holds facts, not trees.
// A record is DATA: it may carry the file's facts, never a candidate's shortcut back
// to them. `checkRecord` puts `c.file` back from `record.facts` when the checks run.
const withoutFile = (candidates: readonly Candidate[]): Candidate[] =>
	candidates.map((c) => {
		const { file: _file, ...rest } = c;

		return rest;
	});

const extractFileFacts = (abs: string, run: { arch: Arch; project: Project; repoFiles: string[]; text?: string }): FileRecord => {
	// A record is read FOR a file and outlives its syntax: a CSS template keeps the
	// position it was found at, and the check restores what it needs by position.
	const { arch, project, repoFiles } = run;
	const capture = beginNotices();
	// In `usage: checker` the answers are NOT asked for here: the run's usage pass
	// asks them, and `checkRecord` puts them back (`applyUsage`). In `usage: index`
	// they come from the occurrence index, which needs no project — so they are
	// asked right here, and the run needs no usage pass at all.
	const { ctx, candidates, fileFacts, text } = collectFacts(abs, arch, project, repoFiles, usageMode() === "index", true, run.text);

	return {
		rel: ctx.rel,
		hash: hashOf(text),
		deps: depsOf(fileFacts, repoFiles),
		notices: capture.end(),
		facts: fileFacts,
		candidates: withoutFile(candidates),
		objects: [],
	};
};

// The context a check layer needs, built from the record alone. `sf` is absent
// on purpose: a check that reached for the syntax would be a second reading of
// the file, not a reading of its facts.
const recordContext = (
	record: FileRecord,
	run: { arch: Arch; repoFiles: string[]; dedupe: SeenStore },
): FileContext => {
	const repoRoot = run.arch.repoRoot ?? ".";
	const rel = record.rel;

	return {
		abs: path.resolve(repoRoot, rel),
		rel,
		dir: path.posix.dirname(rel),
		basename: path.posix.basename(rel),
		repoRoot,
		aliases: run.arch.aliases ?? {},
		arch: run.arch,
		entities: [],
		entityCtx: null,
		facts: null,
		repoFiles: run.repoFiles,
		dedupe: run.dedupe,
	};
};

// A record's css templates are data: the expressions they quoted are the
// template node's, found by the position the fact kept.
const restoreTemplates = (candidates: readonly Candidate[], rel: string, project: Project): void => {
	for (const candidate of candidates) {
		for (const template of candidate.framework?.css?.templates ?? []) restoreResolution(template, rel, project);
	}
};

// The checks themselves, in the order the pipeline runs them. Both entry points
// below end here: the record path hands over data, the live reference path hands
// over the context `collectFacts` built. A difference between the two is then a
// difference in the translation to data, never in the checks.
const runChecks = (
	ctx: FileContext,
	withEntities: Candidate[],
	run: {
		arch: Arch;
		project: Project | null;
		repoFiles: string[];
		dedupe: SeenStore;
		present: string[];
		live: boolean;
		parts: Parts;
	},
): void => {
	const { arch, project, repoFiles, dedupe, present, live, parts } = run;
	const { before, nodes, after } = parts;
	// WHAT THE SCAN SEES: the judged relations are the graph's arrows, so this
	// file's answer is recorded while the checks run and committed when they end.
	beginObserved(ctx.rel, ctx.repoRoot ?? "");
	// The project-wide entity index serves two things, both lazy: the `entity`
	// scope a filter can navigate, and the objects resolution resolves against.
	if (namesCodeEntity(arch.rules)) defineCodeEntity(ctx.facts, () => entityScope(projectEntityIndex(arch, repoFiles)));
	// The literals themselves live in the record as positions; a rule that names
	// an object entity is the one asking for the nodes, so only then is the
	// project consulted. A record read back from the index carries the resolution
	// it was written with — there is no project to re-resolve against, and a rule's
	// resolution step must then leave the stored answer alone.
	if (project) {
		ctx.objectsFor = (slugs) => objectsFor(projectEntityIndex(arch, repoFiles), slugs, arch);
		// A record's css templates are data: the expressions they quoted are the
		// template node's, found by the position the fact kept. The live path read
		// the template from its node, so its resolution is already registered.
		if (!live) restoreTemplates(withEntities, ctx.rel, project);
	}
	// ENTITY HOMES: every candidate must fit its entity's declared home.
	checkEntityHomes(withEntities, ctx, arch, before);
	// UNCLASSIFIED: the pieces no entity describes, and the file nothing
	// describes. The lookalike question is about folders other than this file's,
	// so it needs a project that holds every scanned file.
	if (project) checkUnclassified(withEntities, { present, ctx, arch, project, repoFiles, out: nodes });
	// STRUCTURE: the node tree, then the built-in structure rule (kind +
	// declaration), then the rules.
	checkTree(ctx.rel, arch, after, findingFrom, ctx.facts, ctx.repoFiles);
	checkFinally(ctx, arch, after, findingFrom);
	checkRules(arch.rules, ctx, after, findingFrom, dedupe);
	// The rules are the only reader of a template's capability; the readings they
	// materialised are written on the facts, so the closures (and the live source
	// they hold) go now rather than at the end of the process.
	forgetResolutions(withEntities);
	endObserved(ctx.rel);
};

// Classify the candidates and fill the context the checks read: the step both
// entry points share.
const classifyInto = (
	ctx: FileContext,
	candidates: Candidate[],
	fileFacts: FileFacts,
	run: { arch: Arch; repoFiles: readonly string[] },
): { present: string[]; withEntities: Candidate[] } => {
	const { arch, repoFiles } = run;
	const {
		present,
		entityCtx,
		candidates: withEntities,
	} = classifyEntities(candidates, arch.entities ?? {}, arch, fileFacts);
	ctx.entities = present;
	ctx.entityCtx = entityCtx;
	fileFacts.entities = [...new Set<string>(present)];
	// File facts (candidates attached) — the rules' filter target.
	ctx.facts = { ...fileFacts, candidates: withEntities, entities: [...new Set(present)], repoFiles: [...repoFiles] };

	return { present, withEntities };
};

// The record's checks. `project` is passed only to the two questions that need
// it (CSS resolution, the object literals a rule resolves against) and to the
// lookalike scan, which asks about OTHER files; `null` answers the rule layer
// from the record alone.
const checkRecord = (
	record: FileRecord,
	run: {
		arch: Arch;
		project: Project | null;
		repoFiles: string[];
		dedupe: SeenStore;
		// The file's syntax, when the run still has it: the object literals a record
		// offers are read from the AST once and kept as places. A record read back
		// from the index already carries them.
		sf?: SourceFile | null;
		// The checker's answers for this file, from the run's usage pass. Absent when
		// the config reads no usage fact or the index had none: the record's own
		// `null`s stand.
		usage?: Usage | null;
	},
): Parts => {
	const { arch, project, repoFiles, dedupe } = run;
	const ctx = recordContext(record, { arch, repoFiles, dedupe });
	// `c.file` is the snapshot every candidate carries — one shared object, put
	// back here so a record that went through JSON keeps the same answers.
	for (const candidate of record.candidates) candidate.file = record.facts;
	// The checker's answers are data now: put them back before anything reads a
	// candidate, so every layer below sees the facts a live run would. A caller that
	// holds this file's syntax and has no stored answer (the one-file path) has them
	// asked right here: that is cheap for one file, and the indexed run never does it.
	const usage = run.usage ?? (run.sf ? usageFor(run.sf, record.candidates, arch.repoRoot ?? ".") : null);
	applyUsage(record.candidates, usage);
	const { present, withEntities } = classifyInto(ctx, record.candidates, record.facts, { arch, repoFiles });
	// The record keeps the CLASSIFIED pieces: they are what the project-wide index
	// groups by entity, so a run that reads the record back needs no classify pass.
	record.candidates = withEntities;
	if (run.sf) record.objects = fileObjects(run.sf, withEntities);
	const parts: Parts = { before: [], nodes: [], after: [] };
	const capture = beginNotices();
	runChecks(ctx, withEntities, { arch, project, repoFiles, dedupe, present, live: false, parts });
	record.notices = [...(record.notices ?? []), ...capture.end()];
	// The report is the same whether this file was read now or in an earlier run:
	// its lines are repeated here, in the order the reading produced them — the
	// usage pass, which ran after the extraction, last.
	replayNotices(record.notices);
	replayNotices(usage?.notices ?? []);

	return parts;
};

// The REFERENCE path: the same checks on the context `collectFacts` built, with
// no record in between. It exists so a parity run can compare the two
// (`FA_CHECKS=live`); nothing else calls it.
const checkLive = (
	abs: string,
	run: { arch: Arch; project: Project; repoFiles: string[]; dedupe: SeenStore },
): Parts => {
	const { arch, project, repoFiles, dedupe } = run;
	const { ctx, candidates, fileFacts } = collectFacts(abs, arch, project, repoFiles, needsUsage(arch), false);
	for (const candidate of candidates) candidate.file = fileFacts;
	const { present, withEntities } = classifyInto(ctx, candidates, fileFacts, { arch, repoFiles });
	const parts: Parts = { before: [], nodes: [], after: [] };
	runChecks(ctx, withEntities, { arch, project, repoFiles, dedupe, present, live: true, parts });

	return parts;
};

// The record as the index keeps it: data only. The one field a run must not write
// is the shared facts snapshot every candidate points at (it is re-attached on
// read), and the file's own copy of its candidates is the `candidates` list.
const slimmable = (record: FileRecord): FileRecord => {
	for (const candidate of record.candidates) delete candidate.file;
	record.facts.candidates = [];

	return record;
};

export { extractFileFacts, checkRecord, checkLive, needsUsage, slimmable, namesCodeEntity };
export type { FileRecord, Parts };
