// Per-file facts on the SHARED FILE INDEX — one section per tool.
//
// The index itself (`@md-code/utils/node/file-index`) is a JSON Lines file with
// one record per file: the common facts (`p`, `m`, `s`, `h`) plus a map of named
// opaque sections. This module is the section side of that contract: it decides
// which records are still usable, hands back the ones that are, and writes the
// ones a run recomputed. A section value is
//
//   { v: <schema version>, tool: <fingerprint>, facts: <the tool's JSON>, sig?: <global input> }
//
//   v        schema version of THIS section — a bump invalidates every record
//   tool     what the facts were derived with: package version + the config that
//            changes facts + a hash of the tool's own code
//   facts    the tool's own JSON, opaque here (one array per file)
//   sig      optional signature of a GLOBAL input the facts depend on (a
//            canonical-name set, for instance): a mismatch marks the record stale
//   m, s     the stat of the file these facts describe, taken BEFORE it was read
//            (node/file-index `FileStamp`): the section's own stamp
//
// WHY A SECTION CARRIES ITS OWN STAT. One record per file holds every tool's section,
// and the record HEADER (`m`, `s`, `h`) is shared. `status()` is the header's test, so
// the first tool that rewrites its section of a changed file refreshes the header for
// everybody — and every other section of that record, which still describes the bytes
// before the change, looked fresh. With a stamp per value the header keeps the meaning
// it always had (did this file change since the record was written: the write path
// needs that too) while each tool asks about its own facts. A value without a stamp is
// a value nobody can date — every record written before this was added — so it is
// stale, and recomputed once.
//
// Nothing here knows what a fact MEANS: a tool names its section, bumps `v` when
// the stored shape changes, and passes whatever JSON it wants back. That is what
// lets several tools share one index file, each reading only its own section.
//
// THE INDEX IS NOT THE SOURCE OF TRUTH. A missing file, a foreign root, a broken
// line, an incompatible schema or a lock somebody else holds must leave the run
// on its cold path, unchanged: every entry point here returns `null`/a warning
// instead of throwing into the caller, and nothing is written when the index is
// not usable.
//
// WHAT A CODE HASH IS: `hashSnapshot` hashes the CONTENT of the files it is given,
// not their stat. A rebuild that produces the same bytes therefore leaves a
// fingerprint untouched and every stored record stays usable; a stat-based
// snapshot would invalidate the whole index on every `build` without a single
// source change, which is exactly what a cache must not do. Hashing costs one
// read of the given tree (a tool's own compiled directory: tens of files, a few
// milliseconds), and it is computed once per process per tool.
"use strict";

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

import { openIndex } from "./file-index.js";
import type { FileStamp, FileStatus, FlushResult, IndexStats } from "./file-index.js";

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

// The slice of the index this module uses, declared structurally: a handle from
// `@md-code/utils/node/file-index` fits it as it is, with no wrapper and no cast.
type IndexSection<T> = {
	get(path: string): T | undefined;
	set(path: string, value: T): void;
	// True when that record carried the section: the count of real drops.
	delete(path: string): boolean;
};

type IndexHandle = {
	readonly root: string;
	readonly issues: readonly string[];
	status(path: string): FileStatus;
	// The file's stat right now, or null when there is no such file. One stat: no read,
	// no bookkeeping, no record needed — a caller uses it to date the bytes it is about
	// to read.
	liveStat(path: string): FileStamp | null;
	section<T extends Json>(name: string): IndexSection<T>;
	// Paths whose record is a tombstone — the file is gone. From memory only.
	tombstones(): readonly string[];
	// Every path the handle knows, live records and tombstones alike, from memory.
	paths(): readonly string[];
	stats(): IndexStats;
	flush(): FlushResult;
	// Rewrites the file without the lines a write blanked (`file-index`, AUTO
	// COMPACTION). Synchronous, under the same lock as a flush, and a no-op when there
	// is nothing to reclaim.
	compact(): void;
};

type OpenIndexArgs = {
	root: string;
	file: string;
	adoptRoot?: boolean;
};

// The location every tool agrees on: inside the turbo cache directory, which is
// gitignored and already excluded from the tools' own file walks.
const DEFAULT_INDEX_FILE = ".turbo/md-code/file-index.jsonl";

const OFF_VALUES = new Set(["off", "none", "false", "0"]);

// One section value, as stored in the record's `x` map. A type alias rather than
// an interface: type aliases get an implicit index signature, which is what makes
// `SectionValue<F>` acceptable where the index wants `Json`.
type SectionValue<F extends Json> = {
	v: number;
	tool: string;
	facts: F;
	sig?: string;
	// The stat of the file these facts describe, taken before it was read. Absent on a
	// value written before this was added, which makes the value stale.
	m?: number;
	s?: number;
};

type Plan = {
	// The facts that are still usable, keyed by the path the caller passed in.
	cached: Map<string, Json>;
	// Paths whose facts must be recomputed: added, changed, removed, recorded under
	// another schema/fingerprint/global input, or stamped with other bytes.
	stale: string[];
	// The stat of every file of the plan that existed when the plan was made, keyed by
	// the path the caller passed in, taken before anything was read — the stamp a
	// recomputed value must carry. Files that are gone are absent (there is nothing to
	// read either).
	stamps: Map<string, FileStamp>;
};

type WriteResult = {
	written: number;
	// Tombstoned records that actually lost this section. A path asked for twice, or one
	// this tool never wrote, is not counted: the number says what the write changed.
	dropped: number;
	// Bytes of section values handed to the index (what a warm run rewrites).
	bytes: number;
	fileBytesBefore: number;
	fileBytesAfter: number;
	// Padding the file carried BEFORE this write and after it: the bytes a compaction
	// would reclaim (file-index, AUTO COMPACTION). A run that keeps rewriting the same
	// records grows the file by the old lines it blanks, and this is how much of it.
	blankBytesBefore: number;
	blankBytesAfter: number;
	// True when the flush that landed this write compacted the file because that
	// padding had grown past the threshold.
	compacted: boolean;
	// One line for the caller to print when the write could not land: a lock somebody
	// else holds, a file that cannot be written. Never thrown, and never the compaction
	// line below: a caller prints these two under different words.
	warning: string | null;
	// The reason a compaction this write triggered did not run, else null. The records
	// themselves landed, so this is not a write failure. The reason alone: `file-index`
	// prefixes its line with the index path and the words "compaction deferred", which
	// the caller's own template spells out (see `compactionReason`).
	compactionWarning: string | null;
};

type SectionEntry = {
	path: string;
	facts: Json;
	// The stat of the bytes these facts describe: the caller's plan stamp, taken BEFORE
	// the read. Absent means "take it when writing" — the weaker guarantee, since the
	// file may have changed in between (see writeSection). Null means the file was not
	// there, so the value is stored undated and is stale next run.
	stamp?: FileStamp | null;
};

// `option` is the caller's resolved setting: `undefined`/`true` → the default
// path, `false`/`"off"` → no index at all, a string → that path (absolute, or
// relative to `root`). The path always comes from outside; this module never
// guesses a cwd.
const resolveIndexFile = (args: { root: string; option?: string | boolean | null }): string | null => {
	const { root, option } = args;
	if (option === false) return null;
	if (option === undefined || option === null || option === true) return path.resolve(root, DEFAULT_INDEX_FILE);
	const value = String(option).trim();
	if (value.length === 0) return path.resolve(root, DEFAULT_INDEX_FILE);
	if (OFF_VALUES.has(value.toLowerCase())) return null;

	return path.isAbsolute(value) ? value : path.resolve(root, value);
};

// Key order is the caller's business only in that it must not matter: two runs of
// the same config must hash the same, however the options object was built.
const stableJson = (value: Json): string => {
	if (value === null || typeof value !== "object") return JSON.stringify(value);
	if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
	const object = value as { [key: string]: Json };
	const keys = Object.keys(object)
		.filter((key) => object[key] !== undefined)
		.sort();

	return `{${keys.map((key) => `${JSON.stringify(key)}:${stableJson(object[key])}`).join(",")}}`;
};

const digest = (text: string): string => crypto.createHash("sha256").update(text).digest("hex").slice(0, 16);

// A fingerprint of any JSON-able value: config hashes, global inputs, tool state.
const hashJson = (value: Json): string => digest(stableJson(value));

const SKIP_DIRS = new Set(["node_modules", "dist", "build", "out", "coverage"]);

const listFiles = (dir: string, out: string[]): void => {
	let entries: fs.Dirent[];
	try {
		entries = fs.readdirSync(dir, { withFileTypes: true });
	} catch {
		return;
	}
	for (const entry of entries) {
		// Dot entries carry no facts (`.git`, `.turbo`, editor state) and the index
		// itself lives in one of them.
		if (entry.name.startsWith(".")) continue;
		const abs = path.join(dir, entry.name);
		if (entry.isDirectory()) {
			if (!SKIP_DIRS.has(entry.name)) listFiles(abs, out);
		} else if (entry.isFile()) {
			out.push(abs);
		}
	}
};

const HASH_CHUNK = 64 * 1024;

// sha256 of one file's BYTES, read in fixed chunks: no file is ever held whole in
// memory, and a file that disappears between the walk and the read hashes as "?"
// instead of throwing a working run off the cold path.
const hashFileContent = (file: string, buffer: Buffer): string => {
	let fd: number;
	try {
		fd = fs.openSync(file, "r");
	} catch {
		return "?";
	}
	const hash = crypto.createHash("sha256");
	try {
		for (;;) {
			const read = fs.readSync(fd, buffer, 0, buffer.length, null);
			if (read <= 0) break;
			hash.update(buffer.subarray(0, read));
		}
	} catch {
		return "?";
	} finally {
		fs.closeSync(fd);
	}

	return hash.digest("hex");
};

const statLine = (file: string): string => {
	try {
		const stat = fs.statSync(file);

		return `${file}\u0000${stat.mtimeMs}\u0000${stat.size}\n`;
	} catch {
		return `${file}\u0000?\n`;
	}
};

// What a directory tree CONTAINS right now. The names and the bytes, not the
// mtime: a rebuild that reproduces the same output changes nothing here, so it
// does not invalidate stored facts — the reason this is a content hash at all.
// A tool that wants its own code in the fingerprint passes `exts` — otherwise the
// artifacts a run writes (catalogs, reports) would change the hash that decides
// whether those artifacts are still valid.
const hashSnapshot = (dirs: readonly string[], exts?: readonly string[]): string => {
	const files: string[] = [];
	for (const dir of dirs) listFiles(dir, files);
	const wanted = exts ? files.filter((file) => exts.includes(path.extname(file))) : files;
	wanted.sort();
	const buffer = Buffer.allocUnsafe(HASH_CHUNK);
	const lines: string[] = [];
	for (const file of wanted) lines.push(`${file}\u0000${hashFileContent(file, buffer)}\n`);

	return digest(lines.join(""));
};

const TS_CONFIG = /^tsconfig.*\.json$/;

// The tsconfigs decide how types resolve, so they are part of the fingerprint of
// a tool that reads types. Their own stat is enough: a rebuild does not rewrite
// them, and the content hash is reserved for the tree a build DOES rewrite.
const hashTsConfigs = (root: string): string => {
	const files: string[] = [];
	listFiles(root, files);
	const configs = files.filter((file) => TS_CONFIG.test(path.basename(file))).sort();

	return digest(configs.map(statLine).join(""));
};

// package version : config hash : code hash — the three inputs that can change
// facts without changing the file they describe.
const toolFingerprint = (args: { version?: string; configHash?: string; codeHash?: string }): string =>
	[args.version || "0", args.configHash || "-", args.codeHash || "-"].join(":");

// One handle per index file per process: opening parses the whole file, and
// several tools (plus the rule path) run inside the same workspace process, so a
// second open would pay the whole file of parsing again for the same records.
//
// THE FILE CAN MOVE UNDER THE HANDLE. A background warm run, a CLI in another
// terminal and the editor's own server all write the same file, and a handle that
// keeps answering from what it read at startup would keep saying "no section"
// after the warm filled it in — for the lifetime of the server. So the on-disk size
// is remembered next to the handle and compared before it is handed out: a file
// that grew or shrank is re-opened. The size, not the mtime, because it is what the
// remembered offsets are relative to; a same-size rewrite in place is the writer's
// own record update, which the handle's `status()` already resolves by stat+hash.
const OPENED = new Map<string, IndexHandle | null>();
const OPENED_SIZE = new Map<string, number>();

const fileBytesAbsentOk = (file: string): number => {
	try {
		return fs.statSync(file).size;
	} catch {
		return -1;
	}
};

const openIndexFor = (args: OpenIndexArgs): IndexHandle | null => {
	const root = path.resolve(args.root);
	const file = path.resolve(args.file);
	const key = `${root}\u0000${file}`;
	if (OPENED.has(key)) {
		const known = OPENED.get(key) ?? null;
		const size = fileBytesAbsentOk(file);
		// Compared against what the handle LOADED (`loadedBytes`), not against a fresh
		// stat of the file: a reader kept by a long-lived server has to notice a file
		// another process wrote — the background warm filling a cold index, a CLI run
		// compacting it — or it answers "not built" until the server restarts. A handle
		// that failed to open is retried once the file appears; a file that disappeared
		// changes nothing for a handle that already read it.
		if (known !== null && size < 0) return known;
		const stale = known === null ? size >= 0 : known.stats().loadedBytes !== size;
		if (!stale) return known;
		OPENED.delete(key);
		OPENED_SIZE.delete(key);
	}
	let handle: IndexHandle | null = null;
	try {
		// `adoptRoot` keeps a foreign header from throwing; the mismatch is then
		// listed in `issues` and `openIndexSection` refuses to use or overwrite that
		// file.
		handle = openIndex({ root, file, adoptRoot: true });
	} catch {
		handle = null;
	}
	OPENED.set(key, handle);
	OPENED_SIZE.set(key, fileBytesAbsentOk(file));

	return handle;
};

const forgetIndexes = (): void => {
	OPENED.clear();
	OPENED_SIZE.clear();
	GATES.clear();
};

// A foreign header root means the records describe another tree: reading them
// would answer for the wrong paths and writing them would destroy somebody
// else's index, so the whole file is refused. The constructor's message is
// `<file>:<line> header root "<root>" differs…`; a section that happens to be
// NAMED "header root" reports `malformed section "header root"` instead, and one
// damaged section must not condemn the whole file — hence the line-number prefix.
const FOREIGN_HEADER = /:\d+ header root "/;
const isForeign = (handle: IndexHandle): boolean => handle.issues.some((issue) => FOREIGN_HEADER.test(issue));

type Opened = { handle: IndexHandle; file: string };

// The handle to read and write through, or `null` to stay on the cold path. The
// file is returned alongside because the caller reports what a write cost.
const openIndexSection = (args: { root: string; option?: string | boolean | null }): Opened | null => {
	const file = resolveIndexFile({ root: args.root, option: args.option });
	if (file === null) return null;
	const handle = openIndexFor({ root: args.root, file });
	if (handle === null || isForeign(handle)) return null;

	return { handle, file };
};

// Reads one stored value back, or refuses it. Everything the caller needs to know
// about a record is checked here: the shape, the schema version, the tool
// fingerprint and, when the section has one, the global input signature.
const entryOf = <F extends Json>(raw: unknown): SectionValue<F> | null => {
	if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
	const value = raw as { [key: string]: Json };
	if (typeof value.v !== "number" || typeof value.tool !== "string") return null;
	if (!("facts" in value)) return null;
	if (value.sig !== undefined && typeof value.sig !== "string") return null;
	const entry: SectionValue<F> = { v: value.v, tool: value.tool, facts: value.facts as F };
	if (typeof value.sig === "string") entry.sig = value.sig;
	// A stamp is read the way it is written: both halves or neither. A malformed one
	// leaves the value undated, which planSection answers with a recompute.
	if (typeof value.m === "number" && typeof value.s === "number") {
		entry.m = value.m;
		entry.s = value.s;
	}

	return entry;
};

// Which of `files` can be answered from the index. Two questions, and a file has to
// answer both: the record's header (`status()` — mtime+size, and a content hash when
// only those disagree, so a tool never hashes a file itself) and the section's own
// stamp. The stat is taken FIRST, before anything is read, and handed back in
// `stamps`: that is the stat the caller must stamp the facts it computes with.
const planSection = <F extends Json>(args: {
	index: IndexHandle;
	name: string;
	v: number;
	tool: string;
	files: readonly string[];
	sig?: string;
}): Plan => {
	const section = args.index.section<SectionValue<F>>(args.name);
	const cached = new Map<string, Json>();
	const stale: string[] = [];
	const stamps = new Map<string, FileStamp>();
	for (const file of args.files) {
		const live = args.index.liveStat(file);
		if (live !== null) stamps.set(file, live);
		if (live === null || args.index.status(file) !== "unchanged") {
			stale.push(file);
			continue;
		}
		const entry = entryOf<F>(section.get(file));
		if (entry === null || entry.v !== args.v || entry.tool !== args.tool) {
			stale.push(file);
			continue;
		}
		if (args.sig !== undefined && entry.sig !== args.sig) {
			stale.push(file);
			continue;
		}
		// The section's own stamp: these facts are usable for the bytes they were computed
		// from, and for no others. An undated value never matches, which is the one-time
		// recompute every record written before stamps existed needs.
		if (entry.m !== live.mtimeMs || entry.s !== live.size) {
			stale.push(file);
			continue;
		}
		cached.set(file, entry.facts);
	}

	return { cached, stale, stamps };
};

const fileBytes = (file: string): number => {
	try {
		return fs.statSync(file).size;
	} catch {
		return 0;
	}
};

// ONE DIRECTORY, ONE NAME. The index is keyed by the repo root, and the same directory
// answers to several names: a symlinked home reaches it as `/home/…` or as
// `/var/home/…`, and the CLI and the editor's server each pick their own. An index
// written under one spelling is foreign under the other (the header check says so), so
// every caller canonicalises the root BEFORE it becomes an index path or a file path,
// and then the file, the header and every abs path in it agree. `follow-architecture`
// learned this first; this is the same rule for the three uniqueness tools.
const canonicalRoot = (dir: string): string => {
	try {
		return fs.realpathSync(dir);
	} catch {
		return dir;
	}
};

/** What a tool's section can answer for this workspace right now. */
type GateState =
	// The index is disabled for this run (`index: "off"`): parse inline, as before.
	| "off"
	// The index is on and this section cannot be answered from it: report that the
	// file is unchecked, start the warm, check nothing.
	| "cold"
	// At least one file's facts came back from the index: run, incrementally.
	| "ready";

type Gate = {
	state: GateState;
	// The index file the verdict is about, `null` when the index is off.
	file: string | null;
	// How many of the asked-for files the index answered: what "ready" was decided on.
	cached: number;
};

// One verdict per process per (index, section, config) state. An editor re-enters a
// rule for every keystroke, and the walk plus the per-file freshness test below is tens
// of milliseconds: the state it depends on is the seal of one file, so that is the key.
// A warm run that fills the section changes the index size or its mtime — the verdict
// follows the file, not the process's start.
const GATES = new Map<string, Gate>();
const GATES_MAX = 32;

const sealOf = (file: string): string => {
	try {
		const stat = fs.statSync(file);

		return `${stat.size}:${stat.mtimeMs}`;
	} catch {
		return "absent";
	}
};

// THE GATE: can this tool's section be used in this workspace right now?
//
// A rule running inside an editor cannot build the corpus: on a fresh clone the first
// lint used to walk and parse every file INSIDE the ESLint server (~50 s, ~3 GB of
// RSS). So a rule asks this question before it touches the corpus, and a "cold"
// answer means: say so once, report the file as unchecked, ask for the background
// warm, and do no work at all.
//
// COLD, precisely:
//  * no index file, or one that is unreadable, foreign, or written under another root;
//  * an index whose records carry no value for this section, or one recorded under
//    another schema version or tool fingerprint (the tool was rebuilt).
//
// NOT cold: a section that answers for SOME files. The rest are recomputed file by
// file, exactly as before — an edit must stay incremental.
//
// A CATALOG THE CALLER CANNOT REBUILD IS THE CALLER'S QUESTION, NOT THIS ONE'S. An
// empty section would make a caller report zero findings silently, which is why the
// artifact matters — but only the caller knows whether it is about to write that
// artifact itself (a `cache: false` run is not; a normal one rebuilds the catalog from
// the index in a walk it pays for anyway). Asked here, "no catalog" would also mean
// "never run", and so "never write the catalog": a gate that deadlocks the very run
// that would satisfy it. So the caller checks its artifact AFTER the refresh it was
// going to do, and falls back to this verdict's cold path if the file is still absent.
//
// `files` is a thunk: a workspace with no index pays no walk at all.
const sectionGate = (args: {
	root: string;
	option?: string | boolean | null;
	name: string;
	v: number;
	tool: string;
	sig?: string;
	// The file list the section is asked about, resolved against `root`.
	files: () => readonly string[];
	// Whatever else the file list depends on (folders, extensions, ignores): the memo
	// key must change when the scope does, or a second scope reads the first verdict.
	scope?: string;
}): Gate => {
	const file = resolveIndexFile({ root: args.root, option: args.option });
	if (file === null) return { state: "off", file: null, cached: 0 };
	const key = [
		path.resolve(args.root),
		file,
		args.name,
		String(args.v),
		args.tool,
		args.sig ?? "-",
		args.scope ?? "-",
		sealOf(file),
	].join("\u0000");
	const known = GATES.get(key);
	if (known !== undefined) return known;

	let verdict: Gate = { state: "cold", file, cached: 0 };
	const handle = openIndexFor({ root: args.root, file });
	if (handle !== null && !isForeign(handle)) {
		const plan = planSection({
			index: handle,
			name: args.name,
			v: args.v,
			tool: args.tool,
			sig: args.sig,
			files: args.files(),
		});
		// An empty corpus is not cold: there is nothing to be stale, and reporting every
		// file of an empty workspace as unchecked would be a lie about a workspace that
		// has no canon at all.
		if (plan.cached.size > 0 || plan.stale.length === 0) {
			verdict = { state: "ready", file, cached: plan.cached.size };
		}
	}
	if (GATES.size >= GATES_MAX) GATES.delete(GATES.keys().next().value as string);
	GATES.set(key, verdict);

	return verdict;
};

/** What an explicit compaction did. */
type CompactResult = {
	before: number;
	after: number;
	// One line for the caller to print when the rewrite could not land (a lock somebody
	// else holds, a file that cannot be written). Never thrown.
	warning: string | null;
};

// Reclaims what the blanked lines of the file cost, outside the automatic threshold.
// A warm run ends with one: it has just rewritten every stale record and left their old
// lines behind, and the next run should start on a file without them.
const compactIndex = (args: { root: string; option?: string | boolean | null }): CompactResult | null => {
	const opened = openIndexSection(args);
	if (opened === null) return null;
	const before = fileBytes(opened.file);
	try {
		opened.handle.compact();
	} catch (error) {
		return { before, after: before, warning: error instanceof Error ? error.message : String(error) };
	}
	// The file was rewritten: a verdict decided on the old bytes has nothing to say about
	// the new ones.
	GATES.clear();

	return { before, after: fileBytes(opened.file), warning: null };
};

// Drops THIS section from the records of files that are gone. A tombstone keeps the
// sections of every tool (the file index drops a record only when nothing is left in
// it), so a tool may drop its own — its facts describe bytes that no longer exist —
// and must never touch another tool's: another tool may still need the import list of
// a file that vanished. Returns how many records actually carried the section.
const dropTombstones = (args: { index: IndexHandle; name: string; paths: readonly string[] }): number => {
	const section = args.index.section<Json>(args.name);
	let dropped = 0;
	for (const file of args.paths) if (section.delete(file)) dropped += 1;

	return dropped;
};

/** What a prune did: records it tombstoned and copies of the section it removed. */
type PruneResult = {
	// Records of files that are no longer on disk and became tombstones here.
	marked: number;
	// Tombstones that actually carried this section.
	dropped: number;
};

// A run that has seen the WHOLE file list can answer the question tombstones()
// cannot: which records this tool wrote in an earlier run describe files that are
// gone now. `keep` is every path of the run; a record outside it is checked against
// the disk — a file that is still there keeps its section, because another run with
// a wider scope may have written it — and only a record whose file vanished is
// tombstoned (via status(), the index's own marking) and loses THIS section. The
// owner of another section decides for itself when its data about a vanished file is
// no longer needed, so no other name is touched. `keep === undefined` means the
// caller does not hold the full list (a single-file lint) and nothing is pruned.
const pruneSection = (args: { index: IndexHandle; name: string; keep?: readonly string[] }): PruneResult => {
	if (args.keep === undefined) return { marked: 0, dropped: 0 };
	const resolved = (file: string): string => (path.isAbsolute(file) ? file : path.resolve(args.index.root, file));
	const keep = new Set(args.keep.map((file) => resolved(file)));
	const known = new Set(args.index.tombstones());
	const section = args.index.section<Json>(args.name);
	let marked = 0;
	let dropped = 0;
	for (const rel of args.index.paths()) {
		const abs = resolved(rel);
		if (keep.has(abs)) continue;
		// Absent from the disk is the only case worth a status() call: it is what turns
		// the record into a tombstone. The stat first keeps a file that merely fell out
		// of this run's scope from paying for a hash it does not need. A disk that cannot
		// answer (a directory this run may not traverse, a symlink loop, a descriptor
		// shortage) says nothing about the file being gone, so it is skipped like one
		// that is there: a tombstone written on a guess is worse than a stale record.
		try {
			if (fs.statSync(abs, { throwIfNoEntry: false }) !== undefined) continue;
			if (args.index.status(abs) !== "removed") continue;
		} catch {
			continue;
		}
		if (!known.has(rel)) marked += 1;
		if (section.delete(abs)) dropped += 1;
	}

	return { marked, dropped };
};

// `file-index` reports a deferred compaction as "<index file> compaction deferred: <reason>"
// and puts that same line into the index's `issues`. A caller's template already carries the
// path and the words, so only the bare reason is handed over. A line of another shape (a
// reason a future `file-index` words differently) is passed through unchanged rather than
// truncated: the caller still gets something printable.
const compactionReason = (file: string, flushed: FlushResult | null): string | null => {
	const line = flushed === null ? null : flushed.compactionWarning;
	if (line === null) return null;
	const prefix = `${file} compaction deferred: `;
	return line.startsWith(prefix) ? line.slice(prefix.length) : line;
};

// Writes the recomputed records, drops this section from the records of files that
// are gone, and flushes once. A lock somebody else holds comes back as a warning line,
// and a compaction the flush could not run as a separate one: the caller's results do
// not depend on either.
const writeSection = <F extends Json>(args: {
	index: IndexHandle;
	file: string;
	name: string;
	v: number;
	tool: string;
	sig?: string;
	entries: readonly SectionEntry[];
	// Tombstoned paths whose copy of THIS section the caller wants gone.
	drop?: readonly string[];
}): WriteResult => {
	const section = args.index.section<SectionValue<F>>(args.name);
	const before = fileBytes(args.file);
	const blankBefore = args.index.stats().blankBytes;
	let bytes = 0;
	for (const item of args.entries) {
		const value: SectionValue<F> = { v: args.v, tool: args.tool, facts: item.facts as F };
		if (args.sig !== undefined) value.sig = args.sig;
		// The stamp of the content these facts describe. A caller passes the one its plan
		// took before the read; this fallback stats the file HERE, which is later than the
		// read and so the weaker guarantee: a file that changes while it is parsed would be
		// dated with bytes its facts do not describe. Every writer in this repo passes the
		// plan's stamp; the fallback is here so that a caller cannot forget the field
		// silently and store an undated value it believed it had dated.
		const stamp = item.stamp === undefined ? args.index.liveStat(item.path) : item.stamp;
		if (stamp !== null) {
			value.m = stamp.mtimeMs;
			value.s = stamp.size;
		}
		section.set(item.path, value);
		bytes += Buffer.byteLength(JSON.stringify(value), "utf8");
	}
	// A file can be tombstoned AND written again in this same call: it was deleted and
	// came back, so the index still carries a tombstone for it while the caller hands
	// over fresh facts. Dropping the section of such a path would erase what was just
	// written, so the two lists are compared as resolved paths (the index reports
	// root-relative ones, a caller passes its own spelling).
	const resolved = (file: string): string => (path.isAbsolute(file) ? file : path.resolve(args.index.root, file));
	const writtenPaths = new Set(args.entries.map((item) => resolved(item.path)));
	const drop = (args.drop ?? []).filter((file) => !writtenPaths.has(resolved(file)));
	const dropped = drop.length === 0 ? 0 : dropTombstones({ index: args.index, name: args.name, paths: drop });
	let warning: string | null = null;
	let flushed: FlushResult | null = null;
	if (args.entries.length > 0 || dropped > 0) {
		try {
			flushed = args.index.flush();
		} catch (error) {
			warning = error instanceof Error ? error.message : String(error);
		}
	}

	return {
		written: args.entries.length,
		dropped,
		bytes,
		fileBytesBefore: before,
		fileBytesAfter: args.entries.length > 0 || dropped > 0 ? fileBytes(args.file) : before,
		blankBytesBefore: blankBefore,
		blankBytesAfter: flushed === null ? blankBefore : flushed.blankBytesAfter,
		compacted: flushed !== null && flushed.compacted,
		// A write leaves something unsaid in two different ways, and the caller prints them
		// under different words: the records did not land (`warning`), or they landed but the
		// padding they left behind did not get reclaimed. Only a caller, which prints one line
		// per file it writes, can say the second one out loud.
		warning,
		compactionWarning: compactionReason(args.file, flushed),
	};
};

export {
	DEFAULT_INDEX_FILE,
	canonicalRoot,
	compactIndex,
	compactionReason,
	forgetIndexes,
	hashJson,
	hashSnapshot,
	hashTsConfigs,
	openIndexSection,
	planSection,
	pruneSection,
	resolveIndexFile,
	sectionGate,
	toolFingerprint,
	writeSection,
};
export type {
	CompactResult,
	FileStamp,
	Gate,
	GateState,
	IndexHandle,
	IndexSection,
	Json,
	Opened,
	OpenIndexArgs,
	Plan,
	PruneResult,
	SectionEntry,
	WriteResult,
};
