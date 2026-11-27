"use strict";

// A SCAN THAT READS ITS OWN PAST: what a run can answer from the file index, what
// it has to ask the syntax again, and how the two are stitched back into one
// answer.
//
// THE ORDER OF A RUN (any mode):
//   1. read the LIGHT section (`fa-out`) of every scanned file: the summary — the
//      classified pieces, the literals' places, the entities, the deps — and the
//      verdicts an earlier run derived. Small (a few MB over a whole repo) and
//      the only thing a warm run reads;
//   2. the zone is what must be read again — see `index-zone.ts` for what makes a
//      summary stale and how far a change reaches;
//   3. the project-wide entity index is rebuilt from the SUMMARIES: every summary
//      carries the classified pieces and the object-literal places of its file, so
//      the pass over every file's syntax does not happen at all;
//   4. the zone is read again and written back in chunks: its record goes to `fa`,
//      its summary to `fa-out`, and the objects are dropped as each chunk lands —
//      a cold run never holds the records of the files it has already read;
//   5. one pass in scan order answers every file: a file whose verdicts are stored
//      and whose facts did not change is REPLAYED from `fa-out` (nothing is read
//      twice), a file in the zone is read back from `fa`, checked, and its verdicts
//      written into `fa-out` alone — the record it was checked from is dropped as
//      its chunk goes by.
//
// WHY THE VERDICTS ARE STORED: everything except the lookalike question is a pure
// function of one record plus the run's shared state, so replaying it from the
// index would replay findings that were deduped per PLACE (`dedupeBy`) against a
// population that no longer exists — the first file of a place wins, and editing a
// file can change the winner. That is why a file whose facts changed is checked
// together with everything the change can reach (the zone): a stored verdict is
// the answer its own facts gave, and the zone is the boundary of what a change
// invalidates.

import {
	finish,
	keepFacts,
	openFactsIndex,
	prune,
	readLight,
	pieceFiles,
	readPeers,
	scanChunks,
	settle,
	type Index,
	type Light,
	type ScanScope,
} from "./fa-index";
import { namedEntitySlugs } from "./rules";
import { namesCodeEntity, slimmable, type FileRecord } from "./facts-record";
import { adoptEntityIndex, projectsOpened, wholeRepoProject } from "./scan-run";
import { replayNotices } from "./report/notices";
import { extendZone, zoneOf } from "./index-zone";
import { runUsagePass } from "./usage-pass";
import { prepareUsage } from "./usage-prepare";
import { addPieces, addSummary, checkOne, emptyRegistry, readOne, type ScanArgs } from "./index-file";
import { summaryOf } from "./fa-values";
import type { Arch } from "./entities/architecture";
import type { Finding } from "./entities/findings";
import type { ProjectEntityIndex } from "./code-entities/project";
import type { SeenStore } from "./utils/seen";

type RunArgs = {
	arch: Arch;
	repoFiles: string[];
	absFiles: readonly string[];
	scope: ScanScope;
	option: string | boolean | null | undefined;
	dedupe: SeenStore;
	// Only these files are REPORTED (`--files`). The rest still feed the index and
	// the project-wide answers, exactly as in a full scan.
	shouldCheck?: ((abs: string) => boolean) | null;
	// Who answers `references`: the checker (default) or the occurrence index.
	usage?: string;
};

type RunStats = {
	mode: "warm" | "hybrid" | "cold";
	stale: number;
	zone: number;
	extracted: number;
	written: number;
	bytes: number;
	// Writes the run performed (one flush each), how many of them the index had to
	// compact the file inside, and the sections a prune dropped.
	chunks: number;
	compactions: number;
	pruned: number;
	warning: string | null;
	// A compaction the write asked for and did not get: the records landed and the
	// file keeps its size. Said once, apart from `warning`.
	compactionWarning: string | null;
	// The usage pass: files it asked about, and the names an answer was stored for.
	usageFiles: number;
	usageNames: number;
	// Whole-repo projects this run built, and how many the checks built (must be 0).
	projectsOpened: number;
	checksProjects: number;
};

type RunOut = { findings: Finding[]; stats: RunStats };

// Read the zone again, store it and hand it to the registry. Both sections are
// written as each chunk fills up: the loop below never holds more than one chunk
// of records, whichever way the zone grew.
type ZoneArgs = {
	run: RunArgs;
	index: Index;
	light: Map<string, Light>;
	// Whether the registry needs the pieces of other files (`bySlug`, the `entity`
	// scope). False for a config that never names a code entity — then the pieces
	// are only ever read back one file at a time, by the check of that file.
	pieces: boolean;
	// Records of a run that may not write (a damaged index): kept only so the
	// checks of this run can run at all.
	kept: Map<string, FileRecord>;
	registry: ProjectEntityIndex;
	absOf: ReadonlyMap<string, string>;
};

// A record is read on the SAME project the checks use — the whole repo. Every
// fact that depends on type resolution (`parameters[].type`, an assignment's
// presence, a call's resolved module) has one answer per program, and a project
// holding only part of the repo gives a different one: `--index off` would then
// report findings the index cannot reproduce. The chunked project this run used
// before is gone for that reason.
const extractZone = (args: ZoneArgs, zone: ReadonlySet<string>): number => {
	const { run, index, light, kept, registry, pieces } = args;
	let extracted = 0;
	for (const rel of zone) {
		const abs = args.absOf.get(rel);
		if (abs === undefined) continue;
		const record = slimmable(readOne(abs, run, wholeRepoProject()));
		extracted += 1;
		const summary = summaryOf(record);
		addSummary(registry, abs, record.rel, summary);
		if (pieces) addPieces(registry, record.candidates);
		const fresh: Light = { findings: null, notices: [...record.notices], summary };
		// The lookalike answer of a fresh file is asked live in the scan pass; the
		// verdicts are written there, once they exist.
		if (!keepFacts(index, abs, record, fresh)) kept.set(abs, record);
		light.set(abs, fresh);
	}

	return extracted;
};

// Nothing to recompute: the verdicts of this file were derived from these very
// facts in an earlier run, and the zone says no change reached it.
const replayStored = (entry: Light | undefined, findings: Finding[]): boolean => {
	if (entry === undefined || entry.findings === null) return false;
	replayNotices(entry.notices);
	findings.push(...entry.findings.before, ...entry.findings.nodes, ...entry.findings.after);

	return true;
};

// One file, checked and — when this run read it again or its verdicts are missing
// — written back at once.
const scanOne = (args: ScanArgs, at: number, findings: Finding[]): boolean => {
	const { run, light, absFiles, live } = args;
	const abs = absFiles[at];
	const entry = light.get(abs);
	// A file outside `--files` is not checked, but what its READING could not read
	// is still part of the report — the light value carries those lines.
	if (run.shouldCheck && !run.shouldCheck(abs)) {
		replayNotices(entry?.notices ?? []);

		return false;
	}
	const fresh = live.has(run.repoFiles[at]);
	if (!fresh && replayStored(entry, findings)) return false;

	return checkOne(args, { abs, entry, fresh }, findings);
};

// The scan itself: one pass in scan order, so the dedupe store, the folder
// counters and the entity scope see every file in the order a cold run saw them —
// and the index is opened once per chunk of files, not once per file.
const scanAll = (args: ScanArgs): { findings: Finding[]; written: number } => {
	const findings: Finding[] = [];
	let written = 0;
	scanChunks(args.index, args.absFiles, (from, to) => {
		for (let at = from; at < to; at += 1) if (scanOne(args, at, findings)) written += 1;
	});

	return { findings, written };
};

const modeOf = (stale: number, zone: number, total: number): RunStats["mode"] => {
	if (stale === 0) return "warm";

	return zone >= total ? "cold" : "hybrid";
};

// The project-wide index, from the summaries: the answers a check gives about
// OTHER files. The `entity` scope is the one question about other files' PIECES:
// asked for by the same predicate that makes the checks read them, so a config
// that never names a code entity never decodes a file it does not check — and a
// config that names one decodes only the files that have it.
const lightIndex = (args: {
	index: Index;
	light: ReadonlyMap<string, Light>;
	absFiles: readonly string[];
	repoFiles: readonly string[];
	arch: Arch;
}): { registry: ProjectEntityIndex; pieces: boolean; kept: Map<string, FileRecord>; known: Set<string>; depsOf: (abs: string) => readonly string[] } => {
	const { index, light, absFiles, repoFiles, arch } = args;
	const registry = emptyRegistry();
	for (let at = 0; at < absFiles.length; at += 1) {
		const entry = light.get(absFiles[at]);
		if (entry !== undefined) addSummary(registry, absFiles[at], repoFiles[at], entry.summary);
	}
	const pieces = namesCodeEntity(arch.rules);
	if (pieces) {
		for (const list of readPeers(index, pieceFiles(light, namedEntitySlugs(arch.rules))).values()) addPieces(registry, list);
	}

	return { registry, pieces, kept: new Map(), known: new Set(light.keys()), depsOf: (abs) => light.get(abs)?.summary.deps ?? [] };
};

// null means "this run may not use an index" — the caller then takes the plain
// path, which remembers nothing and reads every file.
const runIndexed = (run: RunArgs): RunOut | null => {
	const root = run.arch.repoRoot ?? ".";
	prepareUsage(run.usage, root, run.repoFiles);
	const index = openFactsIndex({ root, option: run.option, arch: run.arch, scope: run.scope });
	if (index === null) return null;

	// THE LIGHT PASS: every file's summary and stored verdicts, one decode each. No
	// record is touched, so what a run holds from here on is a few MB, not the repo.
	const light = readLight(index, run.absFiles);
	const absOf = new Map(run.repoFiles.map((rel, at): [string, string] => [rel, run.absFiles[at]]));
	const { zone, stale } = zoneOf({ index, light, absFiles: run.absFiles, repoFiles: run.repoFiles, root });
	const { registry, pieces, kept, known, depsOf } = lightIndex({ index, light, absFiles: run.absFiles, repoFiles: run.repoFiles, arch: run.arch });
	const zoneArgs: ZoneArgs = { run, index, light, pieces, kept, registry, absOf };
	let extracted = extractZone(zoneArgs, zone);
	extracted += extendZone({ zone, known, depsOf, absOf, repoFiles: run.repoFiles }, (paths) => extractZone(zoneArgs, paths));
	// The depth cache answers a question about a file's TEXT, and every answer is
	// already in a record: dropped here, so the scan pass does not keep the
	// candidates of every file the extraction happened to look at.
	delete run.arch.depthCache;
	// Everything extracted is on disk before the checks read it back.
	settle(index);
	// THE CHECKER'S ANSWERS, asked once: one project over the whole repo, the zone's
	// published names only. The records in the zone carry no answer yet; every later
	// check of them reads one from the index instead of opening a project.
	const usage = runUsagePass({ run, index, zone, absOf });
	// The answers are on disk before the first check reads one: a chunk that reads
	// the section would otherwise see a value still queued in this process.
	settle(index);
	// A file whose facts are stored but whose verdicts never landed (a run that
	// stopped between the two) is checked without being read again.
	const partial = [...light.values()].some((entry) => entry.findings === null);
	adoptEntityIndex(registry);
	// Counted from here: a project built AFTER this point would be a second parse of
	// the repo for a question the pass has already answered.
	const beforeChecks = projectsOpened();
	const scanned = scanAll({
		run,
		index,
		light,
		kept,
		absFiles: run.absFiles,
		live: zone,
		// The lookalike question and the css templates a re-read file carries are the
		// two things that still need syntax in the checks; the checker's answers are
		// already stored and read as data.
		projectOpen: zone.size > 0 || partial,
	});
	const done = finish(index);
	// A run that has the whole file list is the one that can tombstone the rest.
	const pruned = prune(index, run.absFiles);
	adoptEntityIndex(null);

	return {
		findings: scanned.findings,
		stats: {
			mode: modeOf(stale, zone.size, run.repoFiles.length),
			stale,
			zone: zone.size,
			extracted,
			written: scanned.written,
			bytes: done.bytes,
			chunks: done.chunks,
			compactions: done.compactions,
			pruned: pruned.dropped,
			warning: done.warning,
			// The names the usage pass stored an answer for, and those that are not null.
			usageFiles: usage.files,
			usageNames: usage.answered,
			// Whole-repo projects this run built, and how many of them the checks built.
			projectsOpened: projectsOpened(),
			checksProjects: projectsOpened() - beforeChecks,
			// Read after the prune: a flush there can be the one that deferred.
			compactionWarning: index.compactionWarning,
		},
	};
};

export { runIndexed };
export { checkIndexed, registryFromIndex } from "./index-file";
export type { RunArgs, RunOut, RunStats };
