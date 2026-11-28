"use strict";

// THE WRITE SIDE OF THE FACTS INDEX: one chunk of values per flush — every
// section, one lock, one fsync — the light values of the checks, the checker's
// answers of the usage pass, and the prune that drops the sections of a file that
// is gone. What is stored and why is described in `fa-index.ts`.

import * as fs from "node:fs";
import {
	pruneSection,
	type FileStamp,
	type Json,
	type Opened,
	type SectionEntry,
	type WriteResult,
} from "@md-code/utils/node/index-cache";
import { jsonOf, slimRecord, type Light, type Usage } from "./fa-values";
import {
	endChunk,
	handleOf,
	OUT_NAME,
	OUT_VERSION,
	PEERS_NAME,
	PEERS_VERSION,
	SECTION_NAME,
	SECTION_VERSION,
	USAGE_NAME,
	USAGE_VERSION,
	takeCompactionWarning,
	takeWarning,
	CHUNK,
	type Index,
} from "./fa-open";
import type { FileRecord } from "@md-code/follow-architecture/facts-record.js";

const sizeOf = (file: string): number => {
	try {
		return fs.statSync(file).size;
	} catch {
		return 0;
	}
};

// The stat the value of `file` describes: the one this run's plan took before the
// file was read. Every queue here is filled from a value that was just computed — a
// record, a summary, a verdict, an answer — so no value is ever carried over, and
// none of them may be dated with the file's stat at WRITE time: that stat is newer
// than the bytes they describe, and a stamp that is too fresh is the staleness this
// exists to prevent. The fallback is for a file no plan of this run named, which
// only a file that appeared after the light pass could be (and that file is never
// queued); it is the weaker guarantee `writeSection` documents, kept for symmetry.
const stampOf = (index: Index, opened: Opened, file: string): FileStamp | null =>
	index.stamps.get(file) ?? opened.handle.liveStat(file);

// Every section of one chunk, then ONE flush: two writes to the same file would
// take the lock and fsync twice for values that belong to the same files.
const writeBoth = (opened: Opened, index: Index): WriteResult => {
	const fileBytesBefore = sizeOf(opened.file);
	const blankBefore = opened.handle.stats().blankBytes;
	let bytes = 0;
	const put = (name: string, v: number, entries: readonly SectionEntry[]): void => {
		if (entries.length === 0) return;
		const section = opened.handle.section<Json>(name);
		for (const entry of entries) {
			const value: { [key: string]: Json } = { v, tool: index.tool, facts: entry.facts };
			const stamp = stampOf(index, opened, entry.path);
			if (stamp !== null) {
				value.m = stamp.mtimeMs;
				value.s = stamp.size;
			}
			section.set(entry.path, value);
			bytes += Buffer.byteLength(JSON.stringify(value), "utf8");
		}
	};
	put(SECTION_NAME, SECTION_VERSION, index.pending);
	put(PEERS_NAME, PEERS_VERSION, index.peers);
	put(OUT_NAME, OUT_VERSION, index.out);
	put(USAGE_NAME, USAGE_VERSION, index.usage);
	let compacted = false;
	let blankAfter = blankBefore;
	let warning: string | null = null;
	let compactionWarning: string | null = null;
	try {
		const flushed = opened.handle.flush();
		compacted = flushed.compacted;
		blankAfter = flushed.blankBytesAfter;
		// The records landed; only the padding they left did not get reclaimed. The
		// reason is carried out as its own sentence, never as a failed write.
		compactionWarning = flushed.compactionWarning;
	} catch (error) {
		warning = error instanceof Error ? error.message : String(error);
	}

	return {
		written: index.pending.length,
		dropped: 0,
		bytes,
		fileBytesBefore,
		fileBytesAfter: warning === null ? sizeOf(opened.file) : fileBytesBefore,
		blankBytesBefore: blankBefore,
		blankBytesAfter: blankAfter,
		compacted,
		warning,
		compactionWarning,
	};
};

// Hand the pending values to the index and drop the handle: the next access
// re-reads the file, which is what keeps one chunk of records in heap instead of
// the whole repo's.
const flushChunk = (index: Index): void => {
	if (
		index.pending.length === 0 &&
		index.peers.length === 0 &&
		index.out.length === 0 &&
		index.usage.length === 0
	)
		return;
	const opened = handleOf(index);
	if (opened === null) return;
	// A record for a file the index has never seen is written with an empty common
	// part (size 0, no hash), and freshness compares THAT: without this stat the
	// record is stale the moment it lands and the next run writes it again. Asking
	// for the status first lets the index record the file's own identity.
	for (const entry of [...index.pending, ...index.peers, ...index.out, ...index.usage]) opened.handle.status(entry.path);
	const result = writeBoth(opened, index);
	index.pending = [];
	index.peers = [];
	index.out = [];
	index.usage = [];
	index.written += result.written;
	index.bytes += result.bytes;
	index.chunks += 1;
	if (result.compacted) index.compactions += 1;
	takeWarning(index, result.warning);
	takeCompactionWarning(index, result.compactionWarning);
	endChunk(index);
};

const maybeFlush = (index: Index): void => {
	if (index.pending.length >= CHUNK || index.out.length >= CHUNK || index.usage.length >= CHUNK) flushChunk(index);
};

// Store a freshly extracted file: its record, its pieces (their own section, so a
// run that never names a code entity never decodes them) and the summary a run
// needs about it before its checks have run (light, `findings: null`). False when
// this run may not write — the caller then keeps the record in memory.
const keepFacts = (index: Index, file: string, record: FileRecord, light: Light): boolean => {
	if (index.refused) return false;
	index.pending.push({ path: file, facts: jsonOf(slimRecord(record)) });
	index.peers.push({ path: file, facts: jsonOf(record.candidates) });
	index.out.push({ path: file, facts: jsonOf(light) });
	maybeFlush(index);

	return true;
};

// Store one file's verdicts; the record it was derived from is already stored.
const keepVerdict = (index: Index, file: string, light: Light): boolean => {
	if (index.refused) return false;
	index.out.push({ path: file, facts: jsonOf(light) });
	maybeFlush(index);

	return true;
};

// Store the checker's answers for one file — written by the run's usage pass, read
// by every later check of that file. Small: two numbers and a few paths per name.
const keepUsage = (index: Index, file: string, usage: Usage): boolean => {
	if (index.refused) return false;
	index.usage.push({ path: file, facts: jsonOf(usage) });
	maybeFlush(index);

	return true;
};

// Everything extracted is on disk before the checks read it back: the scan pass
// asks the index for a record, not for the queue of the extraction.
const settle = (index: Index): void => flushChunk(index);

const finish = (index: Index): {
	written: number;
	bytes: number;
	warning: string | null;
	chunks: number;
	compactions: number;
	compactionWarning: string | null;
} => {
	flushChunk(index);

	return {
		written: index.written,
		bytes: index.bytes,
		warning: index.warning,
		chunks: index.chunks,
		compactions: index.compactions,
		compactionWarning: index.compactionWarning,
	};
};

// One line for a deferred compaction, in the index's own words: the file kept
// its size, and saying "could not write" would be a lie about records that
// landed. Reported once per run by the caller that prints the index's story.
const compactionLine = (file: string, reason: string): string => `${file}: compaction deferred: ${reason} — the file keeps its size`;

// Drop every section of the files that are gone. A run that has seen the whole
// file list is the one that can tell, and it must drop the pieces and the verdicts
// with the record they were derived from: a stale summary would answer for a file
// that no longer exists.
const prune = (index: Index, keep: readonly string[]): { marked: number; dropped: number } => {
	const opened = handleOf(index);
	if (opened === null) return { marked: 0, dropped: 0 };
	let marked = 0;
	let dropped = 0;
	let warning: string | null = null;
	try {
		for (const name of [SECTION_NAME, PEERS_NAME, OUT_NAME, USAGE_NAME]) {
			const result = pruneSection({ index: opened.handle, name, keep });
			marked = Math.max(marked, result.marked);
			dropped += result.dropped;
		}
		opened.handle.flush();
	} catch (error) {
		warning = error instanceof Error ? error.message : String(error);
	}
	takeWarning(index, warning);
	endChunk(index);

	return { marked, dropped };
};

export { flushChunk, keepFacts, keepVerdict, keepUsage, settle, finish, prune, compactionLine };
