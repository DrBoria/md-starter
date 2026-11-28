"use strict";

// Where the per-file parser facts live between runs: on the shared repo index,
// one section per file, instead of being recomputed by every run.
//
// ONE SECTION. An entity record carries nothing that another file could change:
// inheritance, usage and store links are resolved by the matcher, at match time,
// over the whole entity set — the facts of one file are a function of that file
// (and of the TypeScript program around it). So the file's own freshness, the
// schema version and this tool's fingerprint are the whole staleness story; no
// cross-file signature is needed, and a single edited file invalidates exactly
// one record.
//
// WHAT MAKES A RECORD STALE: the stat stored in the section no longer matching
// the file (the value is stamped with the stat taken before it was read, so a
// record whose header another tool refreshed is still stale), the section schema
// version, and the tool fingerprint — package version, the parser options
// (`tsconfig`, `requireExported`), a hash of the repo's tsconfig files, and a hash
// of this package's own code. Thresholds, weights, tuning, ignoredMembers, roots
// and the catalog path are NOT in it: they change verdicts or which files are
// scanned, never the facts of a file.
//
// ANY PROBLEM FALLS BACK TO PARSING: no index, a foreign header root, a broken
// index file, a lock somebody else holds. Nothing here throws.

import * as path from "node:path";

import * as pkg from "@md-code/entities-uniqueness/package.json";
import {
	compactionReason,
	hashJson,
	hashSnapshot,
	hashTsConfigs,
	openIndexSection,
	planSection,
	pruneSection,
	toolFingerprint,
	writeSection,
} from "@md-code/utils/node/index-cache";
import type { Json, SectionEntry } from "@md-code/utils/node/index-cache";

const SECTION_NAME = "entities";
// Bump when the stored facts change meaning (a new record field, a renamed
// key): every record then reads as stale and is rebuilt on the next run.
const SECTION_VERSION = 1;

// The compiled package keeps its layout under `dist/` (rootDir "."), so
// `__dirname` is the directory holding the normalizer, the frameworks and this
// module: hashing it is a hash of the code the facts come from. A source run
// (vitest) hashes the .ts files instead and gets a DIFFERENT fingerprint on
// purpose — facts built by one are not claimed to be valid for the other, and
// neither mode silently reads the other's.
let codeHash: string | null = null;

const codeSnapshot = (): string => {
	if (codeHash === null) codeHash = hashSnapshot([__dirname], [".js", ".ts"]);

	return codeHash;
};

// Fingerprint per root + parser options: the CLI and the rule path share one
// process, and they must agree, or every run would invalidate the other's facts.
const fingerprints = new Map<string, string>();

const fingerprintFor = (config): string => {
	const tsconfig = config.tsconfig ? String(config.tsconfig) : null;
	const requireExported = config.requireExported === true;
	const key = `${config.root}\u0000${tsconfig ?? "-"}\u0000${requireExported}`;
	const known = fingerprints.get(key);
	if (known !== undefined) return known;

	const configHash = hashJson({ tsconfig, requireExported, tsconfigs: hashTsConfigs(config.root) });
	const value = toolFingerprint({ version: pkg.version, configHash, codeHash: codeSnapshot() });
	fingerprints.set(key, value);

	return value;
};

// One rendered warning per index file per process, PER KIND: a lock held elsewhere must
// not print once per file, and neither must a compaction that keeps being deferred. The
// two are different sentences about different things — the records landed or they did
// not — so one must never silence the other.
type WarningKind = "write" | "compaction";
const warned = new Set<string>();

// True the first time this process reports `kind` about `file`.
const first = (kind: WarningKind, file: string): boolean => {
	const key = `${kind}\u0000${file}`;
	if (warned.has(key)) return false;
	warned.add(key);

	return true;
};

// The two lines this module can say about the index. They are NOT the same sentence and
// must not share one: the first means the records did not land, the second that they did
// and only the padding they left behind stayed — a caller that prints "could not write"
// while handing every result back from the index would be lying to the user.
const writeFailed = (file: string, reason: string): string =>
	`file index: could not write ${file}: ${reason} — results are unaffected`;
const compactionDeferred = (file: string, reason: string): string =>
	`file index: ${file}: compaction deferred: ${reason} — the file keeps its size`;

const absOf = (config, file): string => path.resolve(config.root, file);

type Section<F extends Json> = {
	// Absolute file → the facts stored for it; a file absent from this map is
	// stale (or new) and the caller parses it.
	cached: Map<string, F>;
	// Hand the facts of a parsed file over for writing.
	put: (abs: string, facts: F) => void;
	// Write what was put, once. `warning` is already rendered (no prefix).
	finish: () => {
		written: number;
		bytes: number;
		// Padding of the index file before/after this write and whether the flush
		// compacted it (file-index, AUTO COMPACTION). Diagnostics only.
		blankBytesBefore: number;
		blankBytesAfter: number;
		compacted: boolean;
		warning: string | null;
	};
};

// `null` means "no index for this run": the caller parses everything, as before.
const sectionFor = <F extends Json>(config, args: { files: { file: string }[] }): Section<F> | null => {
	const opened = openIndexSection({ root: config.root, option: config.index });
	if (opened === null) return null;

	const tool = fingerprintFor(config);
	const abs = args.files.map((entry) => absOf(config, entry.file));
	const plan = planSection<F>({ index: opened.handle, name: SECTION_NAME, v: SECTION_VERSION, tool, files: abs });

	const cached = new Map<string, F>();
	for (const [file, facts] of plan.cached) cached.set(file, facts as F);
	const entries: SectionEntry[] = [];

	return {
		cached,
		put: (file, facts) => {
			// The stamp of the bytes these facts were computed from: the plan took it
			// before the file was read (absent for a file that is not there).
			entries.push({ path: file, facts, stamp: plan.stamps.get(file) });
		},
		finish: () => {
			const write = writeSection<F>({
				index: opened.handle,
				file: opened.file,
				name: SECTION_NAME,
				v: SECTION_VERSION,
				tool,
				entries,
				// A vanished file leaves a tombstone whose data this tool knows nothing
				// about, so the SECTION OWNER drops its own section from it here, and
				// only its own: follow-architecture keeps the `deps` of a vanished file.
				drop: opened.handle.tombstones(),
			});
			let warning: string | null = null;
			if (write.warning !== null) {
				if (first("write", opened.file)) warning = writeFailed(opened.file, write.warning);
			} else if (write.compactionWarning !== null && first("compaction", opened.file)) {
				// The records landed; a flush that threw carries no compaction result, which is
				// why the two can never both be set.
				warning = compactionDeferred(opened.file, write.compactionWarning);
			}

			return {
				written: write.written,
				bytes: write.bytes,
				blankBytesBefore: write.blankBytesBefore,
				blankBytesAfter: write.blankBytesAfter,
				compacted: write.compacted,
				warning,
			};
		},
	};
};

const absPathOf = absOf;

// A full run walks the whole tree, so it can answer what a single linted file
// cannot: which records THIS tool wrote in an earlier run describe files that are
// gone. A moved or renamed file leaves its old record behind, and only the tool that
// owns the section may drop it. Called at the end of a full run — never from the
// ESLint rule path, which hands its file's source text over and never touches the
// index, and where several linters running at once must not tidy up.
const pruneFacts = (
	config,
	files: { file: string }[],
): { marked: number; dropped: number; warning: string | null } | null => {
	const opened = openIndexSection({ root: config.root, option: config.index });
	if (opened === null) return null;
	const pruned = pruneSection({ index: opened.handle, name: SECTION_NAME, keep: files.map((entry) => entry.file) });
	let warning: string | null = null;
	if (pruned.marked > 0 || pruned.dropped > 0) {
		try {
			// The result used to be dropped on the floor, so a prune whose flush left the padding
			// in place said nothing: the one flush in this module that kept quiet about it.
			const flushed = opened.handle.flush();
			if (flushed.compactionWarning !== null && first("compaction", opened.file)) {
				warning = compactionDeferred(opened.file, compactionReason(opened.file, flushed));
			}
		} catch (error) {
			if (first("write", opened.file)) {
				warning = writeFailed(opened.file, error instanceof Error ? error.message : String(error));
			}
		}
	}

	return { marked: pruned.marked, dropped: pruned.dropped, warning };
};

export { sectionFor, pruneFacts, fingerprintFor, absPathOf, SECTION_NAME, SECTION_VERSION };
