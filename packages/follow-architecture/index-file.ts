"use strict";

// ONE FILE, AS THE INDEXED RUN NEEDS IT: the project-wide index a summary feeds,
// the record of a file this run has to read again, and the check that turns that
// record into the verdicts stored in the light section. Nothing here opens or
// drives the index — `index-run.ts` decides what is read and in which order.

import { checkRecord, extractFileFacts, namesCodeEntity, type FileRecord, type Parts } from "./facts-record";
import { classifyEntities } from "./code-entities/classify";
import { fileObjects, type EntityObject, type ProjectEntityIndex } from "./code-entities/project";
import { keepVerdict, lightAt, pieceFiles, readLight, readPeers, recordAt, usageAt, type Index } from "./fa-index";
import { namedEntitySlugs } from "./rules";
import { replayNotices } from "./report/notices";
import { releaseFile } from "./release-file";
import { openWholeRepoProject, wholeRepoProject } from "./scan-run";
import { openClosure } from "./closure-project";
import { createTsProject, loadSourceFile } from "./entities/ast";
import { pushGroup } from "./utils/group";
import { summaryOf, type Light, type Summary } from "./fa-values";
import type { Arch } from "./entities/architecture";
import type { Candidate } from "./entities/facts";
import type { Finding } from "./entities/findings";
import type { RunArgs } from "./index-run";
import type { Project, SourceFile } from "ts-morph";
import type { SeenStore } from "./utils/seen";

// The project-wide index, rebuilt from summaries. Every piece here was produced by
// the same per-file classification the AST pass runs, so the answers are the ones
// that pass would give — without reading a single record.
const emptyRegistry = (): ProjectEntityIndex => ({
	bySlug: new Map<string, Candidate[]>(),
	objectsBySlug: new Map<string, EntityObject[]>(),
	entitiesByFile: new Map<string, Set<string>>(),
});

// One file's summary, handed to the registry: no parse, only grouping. The pieces
// are not in a summary (they are the bulk of the index), so `bySlug` stays empty
// until `addPieces` is called — which a run does only when a rule names a code
// entity, the same condition that makes the checks ask for `entityScope`.
const addSummary = (index: ProjectEntityIndex, abs: string, rel: string, summary: Summary): void => {
	for (const object of summary.objects) pushGroup(index.objectsBySlug, object.entity, { ...object, path: abs });
	index.entitiesByFile.set(rel, new Set(summary.entities));
};

// One file's classified pieces, for the `entity` scope: the owners of names, keyed
// by entity, exactly the grouping the unfiled pass builds from the same list.
const addPieces = (index: ProjectEntityIndex, candidates: readonly Candidate[]): void => {
	for (const candidate of candidates) {
		if (candidate.entity) pushGroup(index.bySlug, candidate.entity, candidate);
	}
};

// The project-wide index as the INDEX holds it: every file's summary, plus the
// pieces when a rule names a code entity — the same two sections a scan reads
// before its checks. The rule path asks about one file at a time and never walks
// the tree, so this is where its `entity` scope and its objects come from; the run
// caches the answer by its file list, so a lint session reads these sections once.
const registryFromIndex = (
	index: Index,
	arch: Arch,
	absFiles: readonly string[],
	repoFiles: readonly string[],
): ProjectEntityIndex => {
	const light = readLight(index, absFiles);
	const registry = emptyRegistry();
	for (let at = 0; at < absFiles.length; at += 1) {
		const entry = light.get(absFiles[at]);
		if (entry !== undefined) addSummary(registry, absFiles[at], repoFiles[at], entry.summary);
	}
	if (namesCodeEntity(arch.rules)) {
		for (const list of readPeers(index, pieceFiles(light, namedEntitySlugs(arch.rules))).values()) addPieces(registry, list);
	}

	return registry;
};

// One file's record as a run needs it before checking: facts, classified pieces,
// the literals' places. The syntax is released on the way out — facts, objects and
// the templates' positions are what a check needs, never the tree.
const readOne = (abs: string, run: { arch: Arch; repoFiles: string[] }, project: Project): FileRecord => {
	const record = extractFileFacts(abs, { arch: run.arch, project, repoFiles: run.repoFiles });
	// Classify NOW, not in the scan pass: the project-wide index is rebuilt from
	// these values before any file is checked, and it is the entity of a piece that
	// decides which entity owns which object literal.
	const classified = classifyEntities(record.candidates, run.arch.entities, run.arch, record.facts);
	record.candidates = classified.candidates;
	record.facts.entities = [...new Set(classified.present)];
	const sf = project.getSourceFile(abs) ?? null;
	record.objects = fileObjects(sf, classified.candidates);
	if (sf !== null) releaseFile(sf);

	return record;
};

type ScanArgs = {
	run: RunArgs;
	index: Index;
	light: Map<string, Light>;
	kept: Map<string, FileRecord>;
	absFiles: readonly string[];
	live: ReadonlySet<string>;
	projectOpen: boolean;
};

// The record this check reads: read again by this run, stored by an earlier one, or
// — when the index may not be written — still held by the extraction. A record that
// cannot be read back at all is read again here rather than losing the answer.
const recordFor = (args: ScanArgs, abs: string): FileRecord =>
	args.kept.get(abs) ?? recordAt(args.index, abs) ?? readOne(abs, args.run, wholeRepoProject());

// Check one file against the state of this run and store its verdicts. The record
// is dropped with the chunk it was read in: a check reads its OWN record and the
// registry (`bySlug`, objects, entities per file), never another file's facts.
// The one file this check is about, as the scan pass knows it.
type FileAt = { abs: string; entry: Light | undefined; fresh: boolean };

// The live project answers the lookalike layer, and only about a file this run
// read again: a stored record was checked against the syntax of its own run.
// The lookalike nodes are the one answer this run may not be able to ask for:
// without a project they come from the verdicts stored with the record.
const nodesOf = (project: Project | null, parts: Parts, stored: Parts["nodes"]): Parts["nodes"] =>
	project === null ? stored : parts.nodes;

// The verdicts, stored where the next run reads them: the light section.
const storeVerdict = (args: ScanArgs, file: FileAt, record: FileRecord, parts: Parts): boolean => {
	const summary = file.entry?.summary ?? summaryOf(record);
	const verdict: Light = { findings: parts, notices: [...record.notices], summary };
	args.light.set(file.abs, verdict);

	return keepVerdict(args.index, file.abs, verdict);
};

// Check one file against the state of this run. The record is dropped with the
// chunk it was read in: a check reads its OWN record and the registry (`bySlug`,
// objects, entities per file), never another file's facts.
const checkOne = (args: ScanArgs, file: FileAt, findings: Finding[]): boolean => {
	const { run, projectOpen, index } = args;
	const record = recordFor(args, file.abs);
	const project = projectOpen ? wholeRepoProject() : null;
	// The file's record already carries its literals' places, and its checker
	// answers come from the run's usage pass: nothing here needs this file's syntax.
	const usage = index === null ? null : usageAt(index, file.abs);
	const stored = file.entry?.findings?.nodes ?? [];
	const parts = checkRecord(record, {
		arch: run.arch,
		project,
		repoFiles: run.repoFiles,
		dedupe: run.dedupe,
		sf: null,
		usage,
	});
	findings.push(...parts.before, ...nodesOf(project, parts, stored), ...parts.after);

	return storeVerdict(args, file, record, parts);
};

// The buffer's own syntax, in a project of its own: the run's project holds the
// files as they are on disk, and rewriting one of them would answer for the others
// with text nobody saved.
const bufferProject = (abs: string, text: string, arch: Arch): Project => {
	const project = createTsProject({ repoRoot: arch.repoRoot ?? ".", aliases: arch.aliases });
	loadSourceFile(project, abs, text);

	return project;
};

// What this file is checked from: the record (the index's, or one read just now),
// the project it lives in, and the syntax it answers with. `project` is null when
// the record was enough — a fresh record carries its facts, its literals' places
// and the checker's answers, so no syntax is parsed for a file the index can
// answer. A buffer brings its own project: it is text the index has never seen.
type Loaded = {
	record: FileRecord;
	project: Project | null;
	source: SourceFile | null;
	fromDisk: boolean;
};

// The file's own syntax, in a project of its own: `buffer` is text the index has
// never seen, and rewriting the run's project would answer for the others with it.
const fromBuffer = (abs: string, text: string, run: OneFileRun): Loaded => {
	const project = bufferProject(abs, text, run.arch);

	return {
		record: extractFileFacts(abs, { arch: run.arch, project, repoFiles: run.repoFiles, text }),
		project,
		source: project.getSourceFile(abs) ?? null,
		fromDisk: false,
	};
};

// The project a file without a record is read in. A run that already opened the
// whole repo (the scan, or the lookalike question) reuses it — the CLI pays
// nothing new. A rule on one file builds that file's own closure instead: the
// files its syntax reaches, which is what its css values and its parameter types
// are answered from, without the repo-wide parse that made the first check after
// an edit take seconds. With no index at all the checker's own answers (who calls
// a name) have to come from a project holding the repo — a closure would answer
// "nobody" for a helper the rest of the repo calls — so the whole one opens, as
// it always did.
const projectFor = (abs: string, run: OneFileRun): Project => {
	const open = openWholeRepoProject();
	if (open !== null) return open;
	if (run.index === null) return wholeRepoProject();

	return openClosure(abs, run.arch, run.repoFiles);
};

const loadOne = (abs: string, run: OneFileRun, buffer?: string | null): Loaded => {
	if (buffer !== undefined && buffer !== null) return fromBuffer(abs, buffer, run);
	const fromIndex = run.index === null ? null : recordAt(run.index, abs);
	// The record answers on its own; only a file this index cannot answer for is
	// read, and in a project of its own closure.
	if (fromIndex !== null) return { record: fromIndex, project: null, source: null, fromDisk: true };
	const project = projectFor(abs, run);

	return {
		record: extractFileFacts(abs, { arch: run.arch, project, repoFiles: run.repoFiles }),
		project,
		source: project.getSourceFile(abs) ?? null,
		fromDisk: true,
	};
};

type OneFileRun = {
	arch: Arch;
	repoFiles: string[];
	dedupe: SeenStore;
	index: Index | null;
};

// THE ONE-FILE PATH (the ESLint rule): the answer for THIS file, from a record when
// the index has a fresh one and from its syntax when it does not. `sf` is that
// syntax, handed in by the caller because the rule may hold the editor's buffer
// instead of the file on disk; the checker's answers are asked here, on it, when
// the index has none stored.
// THE RULE ONLY READS. A record derived here answers for the project it was derived
// in — a file's closure, or the editor's buffer — and the CLI's warm run must never
// replay such an answer as if the whole repo had given it: `off` would stop matching
// `warm` depending on what was edited in which order. Writing the index stays the
// CLI's alone, so the file the CLI wrote is the file every reader meets.
// The scan already answered this file, and the index still holds that answer:
// the verdict IS the answer. Re-deriving it here would ask the questions that
// needed the project (the lookalike folder, an object literal's resolution)
// again — without one, the answer would quietly be a different one.
const replayed = (abs: string, run: OneFileRun, buffer?: string | null): Finding[] | null => {
	if (buffer !== undefined && buffer !== null) return null;
	const stored = run.index === null ? null : lightAt(run.index, abs);
	if (stored === null || stored.findings === null) return null;
	replayNotices(stored.notices);

	return [...stored.findings.before, ...stored.findings.nodes, ...stored.findings.after];
};

const checkIndexed = (abs: string, run: OneFileRun, buffer?: string | null): Finding[] => {
	const answer = replayed(abs, run, buffer);
	if (answer !== null) return answer;
	const loaded = loadOne(abs, run, buffer);
	const parts = checkRecord(loaded.record, {
		arch: run.arch,
		project: loaded.project,
		repoFiles: run.repoFiles,
		dedupe: run.dedupe,
		sf: loaded.source,
		usage: run.index === null ? null : usageAt(run.index, abs),
	});
	if (!loaded.fromDisk && loaded.source !== null) releaseFile(loaded.source);

	return [...parts.before, ...parts.nodes, ...parts.after];
};

export { emptyRegistry, addSummary, addPieces, readOne, recordFor, checkOne, checkIndexed, registryFromIndex };
export type { ScanArgs };
