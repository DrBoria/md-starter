"use strict";

// OPENING THE FACTS INDEX AND KNOWING WHETHER A STORED VALUE IS STILL OURS: the
// section names and schema versions, the fingerprint (package version, config
// hash, code hash), the handle that is dropped between chunks, and the one warning
// a run is allowed to carry. What goes into the sections is `fa-store.ts`.

import * as fs from "node:fs";
import * as path from "node:path";
import {
	forgetIndexes,
	hashJson,
	hashSnapshot,
	openIndexSection,
	toolFingerprint,
	type FileStamp,
	type Json,
	type Opened,
	type SectionEntry,
} from "@md-code/utils/node/index-cache";
import { DEFAULT_SIMILARITY } from "@md-code/follow-architecture/utils/pattern";
import type { Arch } from "@md-code/follow-architecture/entities/architecture";

const SECTION_NAME = "fa";
// The file's classified pieces: the bulk of the index, and the one part a run
// needs about OTHER files only when a rule names a code entity.
const PEERS_NAME = "fa-peers";
// The verdicts and the summary. One value per file, decoded whole by a warm run.
const OUT_NAME = "fa-out";
// The checker's answers (`references`, `implementations`) for the files a run read
// again. They are statements about EVERY file, so they are asked in a pass of their
// own, on one project over the whole repo, and kept here by position: the checks
// then read a number instead of opening a project.
const USAGE_NAME = "fa-usage";
// The package's own version, read at run time: importing the manifest would make
// the compiler COPY it into `dist/`, where a self-reference resolves against a
// second package root and every `@md-code/follow-architecture/…` import breaks.
let version: string | null = null;

const packageVersion = (): string => {
	if (version !== null) return version;
	version = "0";
	// Compiled: `dist/`, so the manifest is one level up. Run from source (tests,
	// vitest): this file sits in the package root, and the manifest is right here.
	for (const dir of [path.join(__dirname, ".."), __dirname]) {
		const file = path.join(dir, "package.json");
		if (!fs.existsSync(file)) continue;
		const parsed: { name?: string; version?: string } = JSON.parse(fs.readFileSync(file, "utf8"));
		if (parsed.name !== "@md-code/follow-architecture" || typeof parsed.version !== "string") continue;
		version = parsed.version;
		break;
	}

	return version;
};
// Bump when the stored shape changes meaning: every record then reads as stale.
// 2, 3: a record's `deps` also name the modules its re-exports read from, and
// only paths the scan covers. 4: a record carries the notices its reading
// produced, so a run that reads it back repeats them instead of losing them.
// 5: the findings moved to their own section — a run no longer decodes a record
// to answer a question about other files. 6: an import/export fact also names the
// file that DECLARES each name it carries (`declaring`) — a record read back from an
// older index would answer the barrel law with silence.
const SECTION_VERSION = 7;
// The light section's own schema, bumped on its own: a warm run may keep the
// records of every file and recompute the verdicts alone.
const OUT_VERSION = 1;
// The pieces' own schema. Their shape is `Candidate` — the same one a check reads —
// so this moves only when the section does.
const PEERS_VERSION = 1;
// The usage section's own schema: `{answers, notices}` per file, keyed by the
// declaration's start position.
const USAGE_VERSION = 1;
// Files handed to one write. The index keeps the values it was given until the
// handle is dropped, so a run that stored a whole repo at once would hold every
// record in heap next to the very data it was meant to release. One chunk at a
// time — flushed, then the handle dropped — bounds that.
const CHUNK = 500;

// The scan scope a run used. It decides WHICH files are scanned, so a record
// built under another scope is not the same answer.
type ScanScope = { exts: readonly string[]; ignoreDirs: readonly string[]; ignoreGlobs: readonly string[] };

type OpenArgs = {
	root: string;
	// `--index <path|off>` on the command line, `indexPath` in a rule option:
	// undefined/true -> the shared default, false/"off" -> no index at all.
	option: string | boolean | null | undefined;
	arch: Arch;
	scope: ScanScope;
	// Keep the handle open between reads. A SCAN walks the file in chunks and lets
	// the handle go with each one, so it never holds the records of every file it
	// read. A LINT SESSION asks about one file at a time and never ends: it pays
	// the opening (a walk of the whole index) once, not once per pull.
	hold?: boolean;
};

// The run's handle on the sections. `opened` is null between chunks (and until
// the first read) — `handleOf` opens it again on demand.
type Index = {
	root: string;
	option: string | boolean | null | undefined;
	tool: string;
	hold: boolean;
	opened: Opened | null;
	// The stat of a planned file, taken BEFORE anything of this run read it, keyed
	// by absolute path: the stamp every value this run writes carries, so that one
	// tool refreshing the record header of a changed file cannot make another
	// tool's section of that record look fresh (index-cache, THE STAMP ON A SECTION
	// VALUE). Filled by the plans of `fa-index.ts`, first stat wins — a later one
	// could only be newer than the bytes a value was computed from.
	stamps: Map<string, FileStamp>;
	// Records (heavy) and light values waiting for the next flush, and the totals
	// the report quotes.
	pending: SectionEntry[];
	peers: SectionEntry[];
	out: SectionEntry[];
	usage: SectionEntry[];
	written: number;
	bytes: number;
	chunks: number;
	compactions: number;
	warning: string | null;
	warned: boolean;
	// The reason a compaction a write triggered did not run. The records landed, so
	// this is not a failure and is not mixed into `warning`: the run says it once,
	// in its own words, and keeps going.
	compactionWarning: string | null;
	compactionWarned: boolean;
	// Set when the file itself is unusable (foreign header root, broken records):
	// the run then reads nothing from it and writes nothing into it.
	refused: boolean;
};

// One fingerprint per root and config: the CLI and the rule path run in the same
// process and must agree, or every run would invalidate the other's records.
const toolCache = new Map<string, string>();
// The compiled package is flat under `dist/` (rootDir "."), so `__dirname` holds
// the code these facts come from. A source run (vitest) hashes the `.ts` files
// instead and gets a DIFFERENT fingerprint on purpose: facts built by one are not
// claimed to be valid for the other.
let codeHash: string | null = null;

const codeSnapshot = (): string => {
	if (codeHash === null) codeHash = hashSnapshot([__dirname], [".js", ".ts"]);

	return codeHash;
};

// Everything that changes a finding, hashed: the architecture, the scan scope,
// and the similarity threshold a "no entity" finding offers folders by. A value
// that only two callers fill in differently must be normalised here, or the same
// repo gets two fingerprints — the CLI leaves `similarity` to the rule's default.
const configSnapshot = (args: OpenArgs): Json => {
	const { arch, scope } = args;
	const raw = {
		arch: arch.raw ?? null,
		aliases: arch.aliases ?? {},
		similarity: arch.similarity ?? DEFAULT_SIMILARITY,
		scope,
	};

	const copy: Json = JSON.parse(JSON.stringify(raw));

	return copy;
};

// ONE CONFIG HASH per architecture object and scope. The rule asks for the
// fingerprint once per linted file, and the snapshot it is taken over deep-copies
// the whole architecture (every section, shape and rule) and hashes it — thousands
// of copies of the same bytes in one run (measured: `configSnapshot` alone 1.1 s of a
// 6:44 products pass, plus the hashing). The architecture object is per (root,
// config) — the rule path caches it that way — so its IDENTITY is the key; the values
// that are not in the object travel in the inner key, or a second config block would
// read the first one's hash.
const configHashes = new WeakMap<Arch, Map<string, string>>();

const configHashOf = (args: OpenArgs): string => {
	const key = `${args.root}\u0000${args.arch.similarity ?? DEFAULT_SIMILARITY}\u0000${JSON.stringify(args.scope)}`;
	let perArch = configHashes.get(args.arch);
	if (perArch === undefined) {
		perArch = new Map();
		configHashes.set(args.arch, perArch);
	}
	const known = perArch.get(key);
	if (known !== undefined) return known;
	const value = hashJson(configSnapshot(args));
	perArch.set(key, value);

	return value;
};

const toolFingerprintFor = (args: OpenArgs): string => {
	const configHash = configHashOf(args);
	const key = `${args.root}\u0000${configHash}`;
	const known = toolCache.get(key);
	if (known !== undefined) return known;

	const value = toolFingerprint({ version: packageVersion(), configHash, codeHash: codeSnapshot() });
	toolCache.set(key, value);

	return value;
};

// The run's index, or null when this run has none (option off, no index file we
// may use, foreign header root). The caller then stays cold.
const openFactsIndex = (args: OpenArgs): Index | null => {
	const first = openIndexSection({ root: args.root, option: args.option });
	if (first === null) return null;
	// A file this module itself reports as damaged is not a source of facts and not
	// a place to write: one line, then the cold path. Silence would be worse than
	// the slowdown — a damaged index that keeps being read is a wrong answer.
	const issues = first.handle.issues;
	const broken = issues.length > 0;

	return {
		root: args.root,
		option: args.option,
		tool: toolFingerprintFor(args),
		hold: args.hold === true,
		opened: broken ? null : first,
		stamps: new Map(),
		pending: [],
		peers: [],
		out: [],
		usage: [],
		written: 0,
		bytes: 0,
		chunks: 0,
		compactions: 0,
		warning: broken ? `index file ${first.file}: ${issues[0]} — reading cold, not writing` : null,
		warned: broken,
		compactionWarning: null,
		compactionWarned: false,
		refused: broken,
	};
};

const handleOf = (index: Index): Opened | null => {
	if (index.refused) return null;
	if (index.opened !== null) return index.opened;
	index.opened = openIndexSection({ root: index.root, option: index.option });

	return index.opened;
};

// Let the handle go: everything it decoded goes with it. This is what keeps a run
// from holding the records of every file it has read.
const endChunk = (index: Index): void => {
	if (index.hold) return;
	index.opened = null;
	forgetIndexes();
};

const takeWarning = (index: Index, warning: string | null): void => {
	if (warning === null) return;
	if (index.warned) return;
	index.warned = true;
	index.warning = warning;
};

// A deferred compaction is not a write failure: the records are in the file. One
// line per run — the same reason for every chunk that hit it.
const takeCompactionWarning = (index: Index, warning: string | null): void => {
	if (warning === null) return;
	if (index.compactionWarned) return;
	index.compactionWarned = true;
	index.compactionWarning = warning;
};

export {
	openFactsIndex,
	handleOf,
	endChunk,
	takeWarning,
	takeCompactionWarning,
	SECTION_NAME,
	PEERS_NAME,
	OUT_NAME,
	USAGE_NAME,
	SECTION_VERSION,
	PEERS_VERSION,
	OUT_VERSION,
	USAGE_VERSION,
	CHUNK,
};
export type { Index, OpenArgs, ScanScope };
