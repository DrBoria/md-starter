"use strict";

// WHERE A FILE'S FACTS AND ITS VERDICTS LIVE BETWEEN RUNS: two sections of the
// shared repo index, one record per file. `@md-code/utils/node/index-cache` owns
// the file, the lock, the header and the freshness test; this module names the
// sections, reads them back one file at a time, and re-exports the write side
// (`fa-store.ts`) and the stored shapes (`fa-values.ts`) so a caller has one door.
//
// THE TWO SECTIONS, AND WHY: `fa` holds the file's record — its facts, its
// candidates, the places of its literals (data only, see `facts-record.ts`) — and
// `fa-out` holds what the checks concluded from it: the findings, the notices the
// reading produced, and the SUMMARY, the little a run must know about a file it
// does not check (its classified pieces, its literals' places, its entities, its
// deps). A record is ~130 kB and a summary ~2 kB, so a run that read every record
// to answer questions about OTHER files would hold the whole repo in heap: that is
// why the heavy section is only ever decoded one file at a time, while that file
// is being checked, and dropped with the chunk it came in.
//
// WHEN A VALUE IS STALE: the index says the file changed (`status`), the
// section's own stamp disagrees with the file (the stat the value was computed
// from, taken before it was read: another tool refreshing the record header of a
// changed file does not make these values fresh), the section schema version
// moved, or the fingerprint moved — package version, a hash of the config that
// shapes facts and findings, and a content hash of this package's own compiled
// code. `tree` is deliberately NOT in the fingerprint: it is the architecture's
// own file and already hashed as config.
//
// NOTHING HERE THROWS AND NOTHING HERE IS THE SOURCE OF TRUTH: no index, a
// foreign root, a broken line or a lock somebody else holds leaves the caller on
// its cold path. A failed write is a warning line, never a failed run.

import { planSection, type FileStamp, type Json } from "@md-code/utils/node/index-cache";
import {
	endChunk,
	handleOf,
	CHUNK,
	OUT_NAME,
	OUT_VERSION,
	PEERS_NAME,
	PEERS_VERSION,
	SECTION_NAME,
	SECTION_VERSION,
	USAGE_NAME,
	USAGE_VERSION,
	type Index,
} from "./fa-open";
import { flushChunk } from "./fa-store";
import { candidatesOf, lightOf, recordOf, usageOf, type Light, type Usage } from "./fa-values";
import type { Candidate } from "@md-code/follow-architecture/entities/facts.js";
import type { FileRecord } from "@md-code/follow-architecture/facts-record.js";

// The stat every plan of this run took before it read anything, kept for the write
// side: a value is true for the bytes its stamp describes, and for no others
// (index-cache, THE STAMP ON A SECTION VALUE). The FIRST stat of a run wins — a later
// one could only be newer than the bytes a value was computed from, and a stamp that
// is too fresh is exactly the bug this prevents.
const keepStamps = (index: Index, stamps: ReadonlyMap<string, FileStamp>): void => {
	for (const [file, stamp] of stamps) if (!index.stamps.has(file)) index.stamps.set(file, stamp);
};

// The light section of every asked-for file, in one open and one decode each: a
// warm run reads nothing else. A file the index cannot answer for is simply
// absent, and the zone treats it as changed.
const readLight = (index: Index, files: readonly string[]): Map<string, Light> => {
	const out = new Map<string, Light>();
	const opened = handleOf(index);
	if (opened === null) return out;
	const plan = planSection<Json>({
		index: opened.handle,
		name: OUT_NAME,
		v: OUT_VERSION,
		tool: index.tool,
		files,
	});
	keepStamps(index, plan.stamps);
	for (const [file, value] of plan.cached) {
		const light = lightOf(value);
		if (light !== null) out.set(file, light);
	}
	endChunk(index);

	return out;
};

// One file's light value, or null when the index cannot answer for it. Used for
// the files that are gone, which no scan names any more.
const lightAt = (index: Index, file: string): Light | null => readLight(index, [file]).get(file) ?? null;

// One value of one section, or undefined when the index cannot answer for it.
const valueAt = (index: Index, name: string, v: number, file: string): Json | undefined => {
	const opened = handleOf(index);
	if (opened === null) return undefined;
	const plan = planSection<Json>({ index: opened.handle, name, v, tool: index.tool, files: [file] });
	keepStamps(index, plan.stamps);

	return plan.cached.get(file);
};

// One file's record, read while the file is being checked: the facts from `fa` and
// the pieces from `fa-peers`. The caller's chunk is the unit that keeps them alive.
// A stored record whose pieces are gone is no record at all: the file is read again.
const recordAt = (index: Index, file: string): FileRecord | null => {
	const value = valueAt(index, SECTION_NAME, SECTION_VERSION, file);
	if (value === undefined) return null;
	const record = recordOf(value);
	const pieces = valueAt(index, PEERS_NAME, PEERS_VERSION, file);
	const candidates = pieces === undefined ? null : candidatesOf(pieces);
	if (record === null || candidates === null) return null;
	record.candidates = candidates;

	return record;
};

// One file's checker answers, as the run's usage pass stored them. A file the pass
// did not ask about — or an index that predates the section — answers `null`, and
// the record's own `null`s stand: that is what "not asked" has always meant.
const usageAt = (index: Index, file: string): Usage | null => {
	const value = valueAt(index, USAGE_NAME, USAGE_VERSION, file);

	return value === undefined ? null : usageOf(value);
};

// The pieces of the files that have a given entity, in one decode: the `entity`
// scope needs them all at once, and nothing else asks for them at all. A run whose
// rules never name a code entity never reads this section, and one that names a
// slug reads the files carrying it (`pieceFiles`).
const readPeers = (index: Index, files: readonly string[]): Map<string, Candidate[]> => {
	const out = new Map<string, Candidate[]>();
	const opened = handleOf(index);
	if (opened === null) return out;
	const plan = planSection<Json>({ index: opened.handle, name: PEERS_NAME, v: PEERS_VERSION, tool: index.tool, files });
	keepStamps(index, plan.stamps);
	for (const [file, value] of plan.cached) {
		const list = candidatesOf(value);
		if (list !== null) out.set(file, list);
	}
	endChunk(index);

	return out;
};

// Walk the scan in chunks: `visit` sees one chunk's range, may read the records it
// needs, and the chunk's light values are written and its handle dropped after it.
const scanChunks = (
	index: Index,
	files: readonly string[],
	visit: (from: number, to: number) => void,
	size: number = CHUNK,
): void => {
	for (let from = 0; from < files.length; from += size) {
		// A refused index has no handle to open; the caller's records came from the
		// extraction instead, and the values it queues are dropped by `keepVerdict`.
		handleOf(index);
		visit(from, Math.min(from + size, files.length));
		flushChunk(index);
		endChunk(index);
	}
};

// The files whose pieces a registry decodes: only those whose summary names one of
// the slugs the config reads the scope for. A slug no rule names is never read from
// the scope, so decoding its pieces buys nothing. No named slug at all (a filter
// asking only whether the scope has any keys) keeps the answer for every file.
const pieceFiles = (light: ReadonlyMap<string, Light>, named: ReadonlySet<string>): string[] =>
	named.size === 0
		? [...light.keys()]
		: [...light.entries()].filter(([, entry]) => entry.summary.entities.some((slug) => named.has(slug))).map(([abs]) => abs);

export { readLight, lightAt, recordAt, readPeers, pieceFiles, usageAt, scanChunks };
export {
	openFactsIndex,
	handleOf,
	SECTION_NAME,
	OUT_NAME,
	USAGE_NAME,
	SECTION_VERSION,
	OUT_VERSION,
	USAGE_VERSION,
	CHUNK,
} from "./fa-open";
export { keepFacts, keepVerdict, keepUsage, settle, finish, prune } from "./fa-store";
export type { Index, OpenArgs, ScanScope } from "./fa-open";
export type { Light, Summary, Usage, UsageAnswer } from "./fa-values";
