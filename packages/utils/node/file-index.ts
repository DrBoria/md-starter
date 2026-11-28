// Shared, product-independent FILE INDEX (`@md-code/utils/node/file-index`).
//
// WHY IT EXISTS
// The repo's scanners each want to skip the files that did not change since their
// last run. Every one of them is published as a package that may be installed
// ALONE, so the cache cannot belong to a single tool. This module knows nothing
// about any of them: it stores ONE COMMON RECORD per file (relative path, stat,
// sha256 of the content) plus NAMED SECTIONS whose values are opaque JSON that the
// section owner writes and reads; the module never looks inside them. A tool knows
// the names of its own sections and ignores the rest, so N tools can share one
// index file (or keep separate files) without knowing about each other.
//
// ON-DISK FORMAT (JSON Lines, UTF-8, LF) — every line is a complete JSON object
//   line 1  {"v":1,"root":"<the root the caller passed>"}
//   line n  {"p":"src/a.ts","m":1699999999123.456,"s":42,"h":"<sha256 hex>","d":true,"x":{"owner":<json>}}
// p/m/s/h are the common record, computed once by whoever runs first. "d":true is a
// tombstone for a file that no longer exists. "x" holds the per-product section
// values and is omitted when empty, so a missing "x" means "no section data".
// "p" is posix and relative to the header root. Lines are never reordered.
//
// INCREMENTAL STRATEGY
// scan() walks the root (walk() from ./files, default exts/ignore dirs) and does a
// single stat() per file. When mtimeMs AND size equal the stored record the file
// is unchanged and is never opened; otherwise its content is hashed (one file in
// memory at a time, never the whole tree) and the record is updated. Files that
// have a record but were not visited by the walk are tombstoned and reported as
// removed. scan() only touches p/m/s/h/d: it never reads, writes or drops section
// data, so a tombstone keeps its "x" and an absent product can still decide what
// to do with its own stale facts.
//
// flush() writes only the dirty records. A changed line is rewritten IN PLACE at
// its recorded byte offset when the new line fits (the remainder of the old line
// is padded with spaces before the LF, and load() skips space-only lines);
// otherwise the new line is APPENDED FIRST and the old one is blanked to spaces
// afterwards. That order is deliberate: a crash between the two writes then
// leaves the record on disk as a duplicate that load() resolves last-wins, while
// blanking first would leave neither a record nor an entry in `issues`. Cost is
// O(dirty records), never O(file) — except for the header fallback and the
// automatic compaction described below. Before the
// first append the last byte of the file is checked and a missing LF is added, so
// a line truncated by an earlier crash cannot glue itself to the next one (both
// would be lost as a malformed line). flush() fsync()s the data file.
// flush() performs a FULL rewrite when the file has no usable header (a fresh
// file, or a header load() rejected): line 1 can only be produced by a rewrite.
// A handle that loaded an ABSENT file rewrites nothing if the file appeared since
// (another tool started on the same empty index and flushed first): that file is
// loaded and merged like any other foreign write, or the two tools would each
// write "their own" index and the second one would silently drop the first one's
// records.
//
// compact() is a full rewrite (`<file>.tmp` then rename, directory fsync best
// effort). It drops a tombstone only when that tombstone carries NO section data:
// a product that was absent on a run may still need to read its own stale facts,
// so the tombstone keeps its "x". Live records are always kept.
//
// AUTO COMPACTION
// Padding is the price of the two write paths above: a blanked line and the tail of
// a shortened one stay in the file as spaces, and nothing removes them on its own,
// so a file rewritten many times grows by every old line it left behind. flush()
// therefore compacts — under the SAME lock, right after the records it wrote are on
// disk — once the padding has grown past BOTH a floor (COMPACT_MIN_BLANK_BYTES: a
// small file is not worth a full rewrite) and a share of the file
// (COMPACT_BLANK_SHARE: a big file is compacted when the waste is a visible part of
// it). The lock is therefore held for the whole rewrite and not only for the batch
// that triggered it: a writer that waits longer than LOCK_TIMEOUT_MS gives up, lands
// nothing in this run and recomputes those facts in the next one — which is why the
// threshold is high enough (8 MB and a tenth of the file) that a rewrite is rare.
// A compaction failure is NOT thrown at the caller: the records are already on
// disk, so the reason lands in `issues` (ONE line per failed attempt — an attempt
// that is skipped reports nothing new), `stats().compactionPending` stays true, and
// the next flush() that writes tries again — but only once the padding has GROWN
// since that failure, so an obstacle that stands (a full disk, a read-only cache, a
// `<file>.tmp` nobody removed) costs one attempt instead of one per batch. A padding
// that is gone or below the threshold means there is nothing left to compact, and
// `compactionPending` goes back to false there.
// A rewrite that dies HALFWAY is the dangerous case: the loop below has already
// moved the offsets of the records it copied to the layout of `<file>.tmp` while the
// real file was never renamed over, so a later flush() that trusted those offsets
// would rewrite bytes belonging to somebody else's lines. rewrite() therefore
// deletes the partial `<file>.tmp` and re-reads the file it did NOT replace before it
// rethrows, so no offset this handle still holds can name a byte it no longer owns.
//
// TOMBSTONES
// A tombstone is the record of a file that no longer exists. It keeps its section
// values, and only the tool that OWNS a section may drop it: this module reports
// which paths are tombstoned (tombstones(), from memory, no section decoded) and
// section().delete() removes one name, but the decision belongs to the section
// owner — one tool's facts about a vanished file are worthless, while another tool
// may still need the import list of a file that is gone. A tombstone left with no
// section data at all is what compact() finally drops. paths() answers every path the
// handle knows, so a tool that holds the whole
// file list can find the records of files that are gone instead of waiting for a
// scan() to tombstone them.
//
// MANY HANDLES, ONE FILE (rebase)
// A handle's cached byte offsets are only meaningful for the inode they were read
// from, so every write path re-checks that inode first and re-reads the file when
// it changed:
//   - the inode differs (another writer's compact() renamed a fresh file into
//     place): every offset points into a file that no longer exists;
//   - the inode matches but the size moved (another writer appended to the same
//     file, which may have blanked a line our offsets point into).
// In both cases the current file is re-read under the lock, this handle's own
// unsaved records are laid on top, the sections of the re-read lines are decoded
// before their spans are dropped, and only then is anything written: this handle's
// in-memory records win, the other writer's records stay, and neither side ends up
// with a duplicate line. compact() takes the same route, so a compaction cannot
// drop records another writer added since this handle loaded. Reading a line back
// (for a section) checks the same identity and answers `undefined` instead of a
// line from a file that was replaced under us.
//
// ONE WRITER AT A TIME (lock)
// flush() and compact() run under `<file>.lock`, created with O_CREAT|O_EXCL and
// removed afterwards, so two handles on one file — in one process or in two —
// cannot interleave their writes. The file holds the holder's pid, and staleness
// is decided by it: a lock whose pid is a live process is NOT stale, however long
// that process holds it (a writer may pause for seconds on a big scan); a lock
// whose pid is dead is broken at once; a lock without a pid (an older writer, or
// one killed between create and write) falls back to the mtime rule, LOCK_STALE_MS.
// If the lock cannot be acquired within LOCK_TIMEOUT_MS, flush()/compact() throw
// rather than write unprotected. This is a cooperative protocol between processes
// on one machine: it protects the FILE, not the caller's in-memory view of it.
//
// WRITES ARE CHECKED
// Every write goes through one helper that loops until the whole buffer is on disk
// and throws on a short write: a silently truncated record line would corrupt the
// index for every tool, and there is no partial-recovery story for that.
//
// ROOT IDENTITY
// Line 1 names the root the index describes. openIndex() over a file whose header
// root differs from the root it was given THROWS, unless the caller passes
// `adoptRoot: true`. Without that guard the opened index answers for a foreign
// relative namespace, and the first scan() would tombstone every record of the
// other root (which compact() then drops): a detected caller error would silently
// destroy another product's facts. With `adoptRoot` the old permissive behaviour
// applies — the records belong to the opened root — and the mismatch is listed in
// `issues`.
//
// SECTIONS ARE PARSED ON DEMAND
// A record's common part (p/m/s/h/d) is decoded by load(); the section values are
// NOT. load() records, per record, where each section value begins and ends in its
// line, and decodes a value only when that section is asked for that path — so a
// tool pays for its own sections and not for the megabytes another tool stores
// beside them. The line itself is read through one descriptor per handle, opened on
// first use and re-opened when the file it names is replaced, so reading N sections
// of one run does not pay N open/close pairs. A section's value that does not parse lands in `issues` as
// `<file>:<line> malformed section "<name>"` at the moment it is first asked for;
// the header and the record's common part are still checked at load time, as
// before, so a line broken beyond the sections is reported immediately. Writing a
// record (section set/delete, flush of a changed file, compact) needs the whole
// line and therefore decodes that record's remaining sections first; compact()
// instead copies the untouched lines byte for byte, so compaction never grows the
// heap in proportion to foreign section data.
//
// load() streams the file in fixed-size chunks and decodes one physical line at a
// time, so no whole-file string is ever built. A malformed line is pushed onto
// `issues` as `file:line` and skipped — a damaged line never throws. A well-formed line
// that carries a member this module does not know is still a record, but the
// unknown member is reported the same way: it signals a writer this module does
// not understand (or a hand edit), and silently dropping it could turn a
// tombstone's flag into a live record. Reading a record never throws; the throws
// are a foreign header root in the constructor, a lock that cannot be acquired
// within LOCK_TIMEOUT_MS, and the operating system's own error when the path
// itself cannot be opened or read (a directory where the index file should be, a
// file without read permission) — that last one is the caller's mistake, not a
// damaged record.
//
// TOC (table of contents) — `<file>.toc.json`
// load() decodes every line of the file to learn where the records are, which is
// O(file) and the dominant cost of opening a big index (megabytes of section data
// are walked to find a handful of spans). Next to the file this module therefore
// keeps a TOC: the header outcome, the padding count, the issue list and, per
// record, its common members, its byte range and the byte ranges of its section
// values, plus a SEAL of the file it describes (byte size + mtimeMs). load() reads
// the TOC first and rebuilds the in-memory view from it when the seal matches the
// file on disk, and falls back to the line scan otherwise — the module's answers
// are identical either way, the TOC is only a cache of the scan's result.
// The TOC is written by the writer that owns the lock, right after the mutation it
// just made (appendDirty, rewrite, and therefore every compaction), through
// `<file>.toc.json.tmp` + rename: a torn TOC is never adopted, a missing one costs
// one scan. Any mismatch — a missing/invalid TOC, a different root, a different
// version, a moved seal, a record whose byte range cannot exist in the file — is
// not an error: the scan runs and the next write refreshes the TOC.
// ALL offsets in the TOC are BYTE offsets (`o`/`b` for the record's line, `x` for
// its section values inside that line), because a character offset and a byte
// offset differ on any line holding non-ASCII text and a reader slicing bytes by a
// character offset would decode a value shifted by the multi-byte amount. Byte
// offsets are what the file itself speaks, and every read in this module is a byte
// range read.
// RESIDUAL RISK: the seal is (size, mtimeMs). On a filesystem with coarse
// timestamps (a whole second, or two) a rewrite that keeps the byte size and lands
// inside the same tick can leave a TOC that matches by seal and describes the
// previous layout. The index file is written by this module only, always in
// growing/shifting layouts, so this needs a same-size rewrite within one tick; when
// it happens, a reader sees the records a replacement briefly produced, not
// corruption — the next flush() with a moved mtime refreshes the TOC, and deleting
// `<file>.toc.json` always forces the exact scan path.
// A TOC also removes the loader's own diagnostics: a malformed line or a duplicate
// record found by that one scan is carried in the TOC's `issues`, so a TOC-backed
// handle reports the same `issues` a scan would (that is why the field is kept
// rather than recomputed).
//
// KNOWN LIMITATION
// An edit that keeps BOTH mtimeMs and size is invisible to scan(): the stat still
// matches, so the file is not opened and its hash is not recomputed. status()
// sees such an edit only when the caller's stat differs for another reason (a
// touched mtime or a different size); otherwise the stale hash is reported
// unchanged. Callers that need exact freshness must not preserve mtime across
// content changes.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { walk } from "./files.js";

/** Any value a section may store: exactly what survives a JSON round-trip. */
export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };

/** One file: the common record plus the section values its owners maintain. */
export type FileRecord = {
	path: string;
	mtimeMs: number;
	size: number;
	hash: string;
	deleted: boolean;
	sections: Record<string, JsonValue>;
};

export type OpenOptions = {
	// Directory the index describes; stored verbatim in the header line.
	root: string;
	// Path of the JSON Lines index file. The caller owns it: no default, no cwd.
	file: string;
	// Accept an index whose header names a DIFFERENT root instead of throwing.
	// The mismatch is still listed in `issues`, and the records on disk become this
	// index's own (a later scan() may tombstone them). Default: throw.
	adoptRoot?: boolean;
};

export type ScanResult = {
	added: string[];
	changed: string[];
	removed: string[];
};

export type FileStatus = "unchanged" | "changed" | "added" | "removed" | "unknown";

/**
 * What a file looked like at one moment: the two numbers `refresh` treats as the
 * freshness of a record. A section value carries them so that it can say which
 * bytes its facts describe (node/index-cache, THE STAMP ON A SECTION VALUE).
 */
export type FileStamp = { mtimeMs: number; size: number };

/** What the file costs: how many records it holds and how many bytes on them. */
export type IndexStats = {
	// Record lines that are not tombstones.
	records: number;
	// Records with unsaved changes: they reach the file on the next flush().
	dirty: number;
	// Size of the file on disk; 0 while it does not exist.
	fileBytes: number;
	// The size this handle has READ or last WRITTEN: what its entries describe. It
	// differs from `fileBytes` when another process has written the file since (a
	// background warm, a CLI run), which is how a long-lived reader knows its cached
	// offsets are about an older file. 0 for a file that was not there when it loaded.
	loadedBytes: number;
	// Bytes a file with nothing to reclaim weighs: the header plus the content of
	// every record line on disk, tombstones included. A compacted file is about this
	// big.
	liveBytes: number;
	// Bytes of padding — the spaces a blanked line became and the tail a shortened
	// line left behind, plus the blank lines an earlier writer left. This is what
	// compact() reclaims (see AUTO COMPACTION).
	blankBytes: number;
	// Records whose file is gone and that are still on disk.
	tombstones: number;
	// True while a compaction that was due could not run (see AUTO COMPACTION).
	compactionPending: boolean;
	sections: string[];
};

/** What one flush() did beyond putting the dirty records on disk. */
export type FlushResult = {
	// True when this flush compacted the file because the padding was due.
	compacted: boolean;
	blankBytesBefore: number;
	blankBytesAfter: number;
	// The reason a due compaction did not happen (the same line is in `issues`),
	// else null. Never thrown: the records themselves did land.
	compactionWarning: string | null;
};

export interface FileIndex {
	readonly root: string;
	// `file:line` of every line load() could not use. Never thrown, only listed.
	readonly issues: string[];
	scan(): ScanResult;
	status(path: string): FileStatus;
	// The file's stat right now, or null when it is not there (or not a file). One
	// stat, no reading and no bookkeeping: unlike status() it answers for any path,
	// hashed or not, and it moves nothing — a caller uses it to date the bytes it is
	// about to read.
	liveStat(path: string): FileStamp | null;
	record(path: string): FileRecord | undefined;
	section<T extends JsonValue>(
		name: string,
	): {
		get(path: string): T | undefined;
		set(path: string, value: T): void;
		// True when that record carried the section and it is gone now.
		delete(path: string): boolean;
	};
	flush(): FlushResult;
	compact(): void;
	// Root-relative posix paths whose record is a tombstone, in file order. Answered
	// from memory: no section value is decoded and nothing is read from disk.
	tombstones(): string[];
	// Root-relative posix paths of every record this handle knows — live and
	// tombstoned — in file order, also from memory. What a tool needs to notice that
	// records it wrote in an earlier run describe files this run never saw.
	paths(): string[];
	stats(): IndexStats;
	// How this handle built its view of the file: how many records the sidecar TOC
	// described (0 when the file was scanned), why a TOC that was there was not used, and
	// how many section reads had to decode a whole line instead of one span. For a
	// measurement that proves which path is in use — deliberately NOT part of stats(),
	// which a TOC-backed handle answers exactly like a scanned one (see tests/toc.test.ts).
	tocInfo(): TocInfo;
}

/** What `tocInfo()` reports about the sidecar TOC this handle loaded. */
export type TocInfo = {
	// Records the adopted TOC described; 0 when the file was loaded line by line.
	accepted: number;
	// Why a TOC next to the file was not adopted (a missing one is not reported).
	rejected: string | undefined;
	// Section reads that found no span and decoded the whole line: a non-zero count means
	// the TOC described its file incompletely.
	fallbacks: number;
};

const LF = 0x0a;
const COMMA = 0x2c;
const CLOSE_BRACE = 0x7d;
// Load reads this many bytes at a time; one physical line is the largest string
// the module ever materialises while loading.
const READ_CHUNK = 64 * 1024;
// Lock discipline around flush()/compact() — see ONE WRITER AT A TIME above.
const LOCK_RETRY_MS = 25;
const LOCK_TIMEOUT_MS = 5_000;
const LOCK_STALE_MS = 10_000;
// AUTO COMPACTION — see the header. Padding is only reclaimed by a full rewrite, so
// flush() has to decide when the waste justifies one: past this floor in absolute
// bytes (a small index is never worth a rewrite) AND past this share of the file
// (a big one is compacted once the padding is a visible part of it, never for a few
// hundred kilobytes).
// The floor used to be 16 MB and the share 0.2 — a 255 MB index was allowed to carry
// 51 MB of padding before anyone reclaimed it, and 43 MB of blank lines sat in the
// workspace's own file. 8 MB / 0.10 holds the same shape at half the waste: a small
// index is still never rewritten for a few hundred kilobytes, and a big one is
// compacted once a tenth of it is dead (a rewrite measures ~100 ms on 255 MB).
const COMPACT_MIN_BLANK_BYTES = 8 * 1024 * 1024;
const COMPACT_BLANK_SHARE = 0.1;

// TOC (see TOC in the header): a sibling of the index file, adopted only when its
// seal matches the file and its version is this one.
const TOC_VERSION = 1;
const TOC_SUFFIX = ".toc.json";

// A record of a real index can be megabytes (its `fa-peers` section alone runs to a
// hundred kilobytes), and the spot-check of a TOC runs on every open: short records
// are parsed whole and compared span by span, longer ones only have the boundaries of
// their spans looked at, which costs a few syscalls per section.
const SPOT_CHECK_WHOLE_BYTES = 64 * 1024;
const SPOT_CHECK_RECORDS = 3;

// A real sleep, not a spin: flush()/compact() are synchronous by design, and a
// writer waiting for the lock has nothing else to do.
const SLEEP_CELL = new Int32Array(new SharedArrayBuffer(4));
const sleep = (ms: number): void => {
	Atomics.wait(SLEEP_CELL, 0, 0, ms);
};

// Signal 0 only checks for the process' existence: ESRCH means it is gone, and
// anything else (EPERM included) means somebody is still there holding the lock.
const processAlive = (pid: number): boolean => {
	try {
		process.kill(pid, 0);

		return true;
	} catch (error) {
		return !hasCode(error, "ESRCH");
	}
};

// The pid written into a lock file, or `undefined` when the file holds none (an
// older writer, or one killed between creating the file and filling it in).
const readLockPid = (lock: string): number | undefined => {
	try {
		const buffer = Buffer.allocUnsafe(32);
		const fd = fs.openSync(lock, "r");
		let read: number;
		try {
			read = fs.readSync(fd, buffer, 0, buffer.length, 0);
		} finally {
			fs.closeSync(fd);
		}
		const pid = Number.parseInt(buffer.subarray(0, read).toString("utf8").trim(), 10);

		return Number.isInteger(pid) && pid > 0 ? pid : undefined;
	} catch {
		return undefined;
	}
};

// Every write goes through here: a short write would leave half a line behind, and
// a half line is not a recoverable state for this file. The loop is what makes the
// check meaningful — a single writeSync may legally write less than asked.
const writeAll = (fd: number, data: string | Buffer, at: number): void => {
	const buffer = typeof data === "string" ? Buffer.from(data, "utf8") : data;
	let done = 0;
	while (done < buffer.length) {
		const written = fs.writeSync(fd, buffer, done, buffer.length - done, at + done);
		if (written <= 0) throw new Error(`file index: wrote ${done} of ${buffer.length} bytes at ${at}`);
		done += written;
	}
};

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value);

const hasCode = (value: unknown, code: string): boolean =>
	typeof value === "object" && value !== null && (value as { code?: unknown }).code === code;

const toPosix = (value: string): string => (path.sep === "/" ? value : value.split(path.sep).join("/"));

const headerLine = (root: string): string => `{"v":1,"root":${JSON.stringify(root)}}\n`;

// The line to write, and where each of its section values sits inside it. The offsets
// are counted from the very bytes that go to disk (the byte length of every piece as it
// is appended), so a TOC written from them can never describe a line other than the one
// this call produced — see TOC in the header.
const recordLineWithSpans = (record: FileRecord): { line: string; spans: Map<string, Span> } => {
	const common: Record<string, JsonValue> = { p: record.path, m: record.mtimeMs, s: record.size, h: record.hash };
	if (record.deleted) common.d = true;
	let line = JSON.stringify(common);
	const spans = new Map<string, Span>();
	const entries = Object.entries(record.sections);
	if (entries.length > 0) {
		line = `${line.slice(0, -1)},"x":{`;
		let bytes = Buffer.byteLength(line, "utf8");
		let first = true;
		for (const [name, value] of entries) {
			const text = JSON.stringify(value);
			// JSON.stringify() of a value it cannot express (an `undefined` cast into a
			// section) drops the member, exactly as it does for the whole record.
			if (text === undefined) continue;
			const key = `${JSON.stringify(name)}:`;
			if (!first) {
				line += ",";
				bytes += 1;
			}
			first = false;
			line += key;
			bytes += Buffer.byteLength(key, "utf8");
			const length = Buffer.byteLength(text, "utf8");
			spans.set(name, { from: bytes, to: bytes + length });
			line += text;
			bytes += length;
		}
		// Closes the section object and the record: JSON.stringify() above had already
		// written the record's own closing brace, which slice(0, -1) removed.
		line += "}}";
	}

	return { line: `${line}\n`, spans };
};

// One file at a time, released before the next one is read: the index never
// holds the tree's contents, only one file's bytes per hash call.
const hashFile = (abs: string): string | undefined => {
	try {
		return crypto.createHash("sha256").update(fs.readFileSync(abs)).digest("hex");
	} catch {
		return undefined;
	}
};

// Replacing a file is only durable once the directory entry itself is fsynced;
// not every platform allows opening a directory, so a failure is ignored.
const fsyncDir = (dir: string): void => {
	try {
		const fd = fs.openSync(dir, "r");
		try {
			fs.fsyncSync(fd);
		} finally {
			fs.closeSync(fd);
		}
	} catch {
		// Windows / some filesystems: no directory handle, no durability promise.
	}
};

// `undefined` distinguishes a line that is not JSON at all from the JSON literal
// `null`, which parses but is rejected by parseRecord().
const parseOrNull = (text: string): unknown => {
	try {
		const value: unknown = JSON.parse(text);

		return value;
	} catch {
		return undefined;
	}
};

// `null` when the line is not a usable record (shape, not just JSON syntax).
const RECORD_MEMBERS = new Set(["p", "m", "s", "h", "d", "x"]);

// Members of a line this module did not write. They are reported, not dropped:
// `splitRecordLine` only takes its lazy path when "x" is the last member, so an
// unknown member behind "x" means the whole line was parsed — and a member the
// parser ignores would then vanish on the next rewrite without a trace.
const unknownMembers = (common: unknown): string[] =>
	isPlainObject(common) ? Object.keys(common).filter((key) => !RECORD_MEMBERS.has(key)) : [];

const parseRecord = (raw: unknown): FileRecord | null => {
	if (!isPlainObject(raw)) return null;
	const { p, m, s, h, d, x } = raw;
	if (typeof p !== "string" || typeof m !== "number" || typeof s !== "number" || typeof h !== "string") return null;
	if (d !== undefined && typeof d !== "boolean") return null;
	if (x !== undefined && !isPlainObject(x)) return null;
	const sections: Record<string, JsonValue> = {};
	if (isPlainObject(x)) for (const [name, value] of Object.entries(x)) sections[name] = value as JsonValue;

	return { path: p, mtimeMs: m, size: s, hash: h, deleted: d === true, sections };
};

// Where one section value sits inside its record line, in CHARACTER offsets of
// that line: enough to decode exactly that value later, and nothing else.
type Span = { from: number; to: number };

// The end of one JSON value that starts at `start`, or -1 when the text ends
// first. Strings are skipped with their escapes, so a brace inside a string is
// not mistaken for structure.
const skipValue = (text: string, start: number): number => {
	let i = start;
	while (i < text.length && (text[i] === " " || text[i] === "\n" || text[i] === "\t")) i += 1;
	if (text[i] === '"') {
		i += 1;
		while (i < text.length && text[i] !== '"') i += text[i] === "\\" ? 2 : 1;

		return i + 1;
	}
	if (text[i] === "{" || text[i] === "[") {
		let depth = 0;
		let inString = false;
		for (; i < text.length; i += 1) {
			const char = text[i];
			if (inString) {
				if (char === "\\") i += 1;
				else if (char === '"') inString = false;
			} else if (char === '"') inString = true;
			else if (char === "{" || char === "[") depth += 1;
			else if (char === "}" || char === "]") {
				depth -= 1;
				if (depth === 0) return i + 1;
			}
		}

		return -1;
	}
	while (i < text.length && text[i] !== "," && text[i] !== "}" && text[i] !== "]") i += 1;

	return i;
};

// Spans of the top-level members of the "x" object that starts at `start`, plus
// the offset just past that object. `undefined` when the text is not shaped like
// the object this module writes — the caller then falls back to parsing the whole
// line.
const sectionSpans = (text: string, start: number): { spans: Map<string, Span>; end: number } | undefined => {
	const spans = new Map<string, Span>();
	let i = start;
	while (i < text.length && text[i] === " ") i += 1;
	if (text[i] !== "{") return undefined;
	i += 1;
	for (;;) {
		while (i < text.length && (text[i] === " " || text[i] === ",")) i += 1;
		if (text[i] === "}") return { spans, end: i + 1 };
		if (text[i] !== '"') return undefined;
		const keyStart = i;
		i = skipValue(text, i);
		if (i < 0 || i > text.length) return undefined;
		const name = parseOrNull(text.slice(keyStart, i));
		if (typeof name !== "string") return undefined;
		while (i < text.length && text[i] === " ") i += 1;
		if (text[i] !== ":") return undefined;
		i += 1;
		const from = i;
		i = skipValue(text, i);
		if (i < 0) return undefined;
		spans.set(name, { from, to: i });
	}
};

// The single top-level member `name` of a record line: the byte-agnostic offset just past
// its colon (`at`), the offset just past its value (`end`), and -1 for both when the
// member is absent. `undefined` when the text is not an object of members at all, and
// `null` when the member appears more than once: JSON.parse() keeps the LAST one, so no
// single span can describe such a line, and the caller parses the whole line instead.
//
// The member is found by walking it structurally — a section value may itself contain
// `<name>` as a key (`{"x":{"attrs":{"x":null}}}`), so searching for the first
// occurrence of the key's text finds a nested one and every offset behind it is wrong.
const memberOffsets = (
	text: string,
	name: string,
): { member: { at: number; end: number; keyAt: number } | undefined; ambiguous: boolean } | undefined => {
	let i = 0;
	const space = (): void => {
		while (i < text.length && (text[i] === " " || text[i] === "\n" || text[i] === "\t")) i += 1;
	};
	const quoted = JSON.stringify(name);
	space();
	if (text[i] !== "{") return undefined;
	i += 1;
	let found: { at: number; end: number; keyAt: number } | undefined;
	let ambiguous = false;
	for (;;) {
		space();
		if (text[i] === ",") {
			i += 1;
			continue;
		}
		if (text[i] === "}") return { member: found, ambiguous };
		if (text[i] !== '"') return undefined;
		const keyAt = i;
		i = skipValue(text, i);
		if (i <= keyAt || i > text.length) return undefined;
		const key = text.slice(keyAt, i);
		space();
		if (text[i] !== ":") return undefined;
		i += 1;
		space();
		const at = i;
		i = skipValue(text, i);
		if (i < 0) return undefined;
		if (key !== quoted) continue;
		// A second member of that name makes the line ambiguous: the offsets of the first
		// one describe a value the reader of the whole line would not get.
		if (found !== undefined) ambiguous = true;
		else found = { at, end: i, keyAt };
	}
};

// Section spans of one record line, from the text of that line: the single top-level "x"
// member, wherever it sits. `undefined` when the line does not carry exactly one, which is
// what a reader has to treat as "no offsets for this record" (it decodes the whole line).
const layoutOf = (text: string): Map<string, Span> | undefined => {
	const found = memberOffsets(text, "x");
	if (found === undefined || found.ambiguous || found.member === undefined) return undefined;
	const shaped = sectionSpans(text, found.member.at);
	if (shaped === undefined) return undefined;

	return toByteSpans(text, shaped.spans);
};

// A record line split into its common part (parsed now) and the spans of its
// sections (parsed on demand). `sections` is set when the line is not shaped as
// this module writes it: then the whole line is parsed the old way.
const splitRecordLine = (
	text: string,
): { common: unknown; spans?: Map<string, Span>; sections?: Record<string, JsonValue> } | undefined => {
	const found = memberOffsets(text, "x");
	const member = found === undefined || found.ambiguous ? undefined : found.member;
	const shaped = member === undefined ? undefined : sectionSpans(text, member.at);
	// The lazy path parses the members BEFORE "x" and keeps spans for its values, so it
	// is only legal when "x" is the LAST member of the line and at least one member comes
	// before it: with a member behind it (a hand-written or foreign line) the prefix would
	// still parse and that member would silently disappear — a tombstone's "d":true would
	// be read as a live record.
	if (shaped !== undefined && member !== undefined) {
		const head = text.slice(0, member.keyAt).trimEnd();
		const before = head.slice(0, head.endsWith(",") ? -1 : head.length);
		if (text.slice(member.end).trim() === "}" && /[^\s{,]/.test(before)) {
			const common = parseOrNull(`${before}}`);
			if (common !== undefined) return { common, spans: shaped.spans };
		}
	}
	const parsed = parseOrNull(text);
	if (parsed === undefined) return undefined;

	return { common: parsed };
};

// Section spans of one line, as BYTE offsets from the start of that line (see TOC
// in the header): hydrateSection() reads exactly those bytes instead of decoding
// the whole line and slicing a string.
const toByteSpans = (text: string, spans: Map<string, Span>): Map<string, Span> => {
	if (spans.size === 0) return spans;
	// ASCII text has one byte per code unit, so the character offsets already are the
	// byte offsets and nothing has to be recomputed. Buffer.byteLength() is the cheap
	// native test: any non-ASCII code unit costs it more than one byte.
	if (Buffer.byteLength(text, "utf8") === text.length) return spans;
	const bytes = new Map<string, Span>();
	for (const [name, span] of Array.from(spans)) {
		bytes.set(name, {
			from: Buffer.byteLength(text.slice(0, span.from), "utf8"),
			to: Buffer.byteLength(text.slice(0, span.to), "utf8"),
		});
	}

	return bytes;
};

// One record of a TOC file, rebuilt into the in-memory entry it describes, or
// `undefined` when it is not shaped like one (a truncated or hand-edited TOC then
// costs a scan instead of producing an offset nobody can trust).
const tocEntry = (item: unknown): Entry | undefined => {
	if (!isPlainObject(item)) return undefined;
	const { p, m, s, h, o, b } = item;
	if (typeof p !== "string" || p === "") return undefined;
	if (typeof m !== "number" || typeof s !== "number" || typeof h !== "string") return undefined;
	if (typeof o !== "number" || !Number.isInteger(o) || o < 0) return undefined;
	if (typeof b !== "number" || !Number.isInteger(b) || b <= 0) return undefined;
	const pad = typeof item.pad === "number" && Number.isInteger(item.pad) && item.pad >= 0 ? item.pad : 0;
	let spans: Map<string, Span> | undefined;
	if (item.x !== undefined) {
		if (!isPlainObject(item.x)) return undefined;
		spans = new Map<string, Span>();
		for (const [name, value] of Object.entries(item.x)) {
			if (!Array.isArray(value) || value.length !== 2) return undefined;
			const [from, to] = value;
			if (typeof from !== "number" || typeof to !== "number") return undefined;
			// A span has to sit INSIDE the line it belongs to, or the read that follows
			// would decode bytes of the next record as if they were this section.
			if (from < 0 || to < from || to > b) return undefined;
			spans.set(name, { from, to });
		}
	}

	return {
		record: {
			path: p,
			mtimeMs: m,
			size: s,
			hash: h,
			deleted: item.d === true,
			sections: {},
		},
		dirty: false,
		offset: o,
		bytes: b,
		pad,
		// The TOC's own spans are the layout of the line it describes, and the same map is
		// the set of values still to read: a read consumes the second, never the first.
		layout: spans === undefined ? undefined : new Map(spans),
		fromToc: true,
		spans,
		line: 0,
	};
};

type Entry = {
	record: FileRecord;
	// Needs to reach the file on the next flush().
	dirty: boolean;
	// Byte offset of this record's line in the file, -1 while it is not on disk.
	offset: number;
	// Byte length of that line including its LF (a trailing line without LF is
	// treated as if it had one, so the in-place write just extends the file).
	bytes: number;
	// Bytes of trailing space padding INSIDE that line's byte range: what an in-place
	// rewrite of a shorter line left behind. Counted in `blankBytes` (see AUTO
	// COMPACTION), never in `liveBytes`.
	pad: number;
	// Section values this record still has to read from its own line, and the
	// file line they came from (for `issues`). Undefined once every value is
	// parsed, and always undefined for records this handle created itself.
	// The offsets are BYTE offsets from the start of the line (see TOC in the
	// header), so they can be read back from disk without decoding the line.
	spans: Map<string, Span> | undefined;
	// Where the section values sit in the line ON DISK, whether they were read or not:
	// the layout a TOC has to describe. `spans` shrinks as values are read (and is what
	// tells hydrateSection() what is left to decode); writing `spans` into the TOC is what
	// used to erase the offsets of every value an earlier run had read. Never mutated —
	// `undefined` means "ask the line", see writeToc().
	layout: Map<string, Span> | undefined;
	// The record came out of a TOC: a section this handle cannot find a span for is
	// decoded from the whole line (and reported) instead of answering `undefined`.
	fromToc?: boolean;
	// Sections this handle deleted but has not written yet. The re-read line still
	// carries them (the deletion lives only in memory until the next flush()), so
	// the merge after a rebase has to subtract them instead of taking the file's
	// copy back. Cleared by set() of the same name.
	removed?: Set<string>;
	line: number;
};

class JsonlFileIndex implements FileIndex {
	readonly root: string;
	readonly issues: string[] = [];
	// The subset of `issues` that describes the file's LINES (a malformed or duplicate
	// line, an unknown member) and is therefore reproducible by reading the file again.
	// Only this subset goes into the TOC: `issues` also carries what a handle learned
	// while working (a failed compaction, a malformed section) and that must not be
	// replayed as if a fresh scan of the current file had found it.
	private lineIssues: string[] = [];
	private readonly rootAbs: string;
	private readonly file: string;
	private readonly entries = new Map<string, Entry>();
	private headerOk = false;
	private firstLine = true;
	// Set by accept() when line 1 names a root other than the opened one; the
	// constructor either throws on it or moves it to `issues` under `adoptRoot`.
	private headerRootIssue: string | undefined;
	// The root line 1 names, unformatted: the TOC has to be able to reproduce the
	// same `headerRootIssue` a scan of that line would produce.
	private headerRoot: string | undefined;
	// Seal (byte size + mtimeMs) of the file the last writeToc() described: a write
	// path that runs twice for one mutation must not serialize the TOC twice.
	private tocSeal: string | undefined;
	// See tocInfo(): how the view was built. Reset by load(), i.e. by every re-read.
	private tocAccepted = 0;
	private tocRejected: string | undefined;
	private tocRoutine = false;
	private spanFallbacks = 0;
	// dev + ino of the file the cached offsets were read from. A compact() by
	// another writer renames a NEW file into place, so a changed identity means
	// every cached offset is stale and in-place writes must not happen.
	private identity: { dev: number; ino: number } | undefined;
	// Size of the file as of the last load()/write. A writer appending to the SAME
	// inode leaves the identity alone but moves the file under our offsets, so the
	// size is the second staleness signal (see appendDirty).
	private size: number | undefined;
	// One read descriptor for this handle, with the identity it was opened on:
	// reading a section must not cost an open/close pair per record.
	private reader: { fd: number; dev: number; ino: number } | undefined;
	// Padding this handle knows sits in the file: blank lines it found on load and
	// blanked, plus the tails of lines it shortened in place. Reset by rewrite(),
	// which writes every line afresh. See AUTO COMPACTION.
	private blankBytes = 0;
	// A compaction that was due did not run: reported by stats() and retried by the
	// next flush() that writes.
	private compactionDeferred = false;
	// `blankBytes` as of that failed attempt: a retry waits for the padding to grow past
	// it, so an obstacle that stands costs one attempt instead of one per flush().
	private compactionBlockedAt: number | undefined;

	constructor(options: OpenOptions) {
		this.root = options.root;
		this.rootAbs = path.resolve(options.root);
		this.file = options.file;
		this.load();
		const issue = this.headerRootIssue;
		if (issue !== undefined) {
			if (options.adoptRoot !== true) {
				throw new Error(`${issue} — pass { adoptRoot: true } to index this file anyway`);
			}
			// `issues` is ordered by file line, and the header is line 1.
			this.issues.unshift(issue);
		}
	}

	scan(): ScanResult {
		const result: ScanResult = { added: [], changed: [], removed: [] };
		const visited = new Set<string>();
		for (const abs of walk(this.rootAbs)) {
			const rel = this.rel(abs);
			if (visited.has(rel)) continue;
			visited.add(rel);
			const status = this.refresh(rel);
			if (status === "added") result.added.push(rel);
			else if (status === "changed") result.changed.push(rel);
		}
		for (const [rel, entry] of Array.from(this.entries)) {
			if (visited.has(rel) || entry.record.deleted) continue;
			entry.record.deleted = true;
			entry.dirty = true;
			result.removed.push(rel);
		}

		return result;
	}

	status(value: string): FileStatus {
		return this.refresh(this.rel(value));
	}

	liveStat(value: string): FileStamp | null {
		try {
			const stat = fs.statSync(path.join(this.rootAbs, this.rel(value)));

			return stat.isFile() ? { mtimeMs: stat.mtimeMs, size: stat.size } : null;
		} catch {
			return null;
		}
	}

	record(value: string): FileRecord | undefined {
		const entry = this.entries.get(this.rel(value));
		if (!entry) return undefined;
		// The caller asked for the whole record, sections included: read them now.
		this.hydrate(entry);

		return { ...entry.record, sections: { ...entry.record.sections } };
	}

	section<T extends JsonValue>(
		name: string,
	): {
		get(path: string): T | undefined;
		set(path: string, value: T): void;
		delete(path: string): boolean;
	} {
		return {
			get: (value: string): T | undefined => {
				const entry = this.entries.get(this.rel(value));
				if (!entry) return undefined;
				// Only THIS section's value is decoded — the record stays lazy.
				this.hydrateSection(entry, name);
				const stored = entry.record.sections[name];

				return stored === undefined ? undefined : (stored as T);
			},
			set: (value: string, sectionValue: T): void => {
				const entry = this.entryFor(this.rel(value));
				// Writing one section must not drop the others: the line is written
				// whole, so the rest of this record is decoded here.
				this.hydrate(entry);
				entry.record.sections[name] = sectionValue;
				// A value written after a delete() is not removed any more.
				entry.removed?.delete(name);
				entry.dirty = true;
			},
			delete: (value: string): boolean => {
				const entry = this.entries.get(this.rel(value));
				if (!entry) return false;
				if (entry.spans?.delete(name) === true) {
					(entry.removed ??= new Set<string>()).add(name);
					if (entry.spans.size === 0) entry.spans = undefined;
					// Still unparsed: dropping the span drops the section, and the rest of
					// the record is never read.
					entry.dirty = true;

					return true;
				}
				if (!(name in entry.record.sections)) return false;
				delete entry.record.sections[name];
				(entry.removed ??= new Set<string>()).add(name);
				entry.dirty = true;

				return true;
			},
		};
	}

	flush(): FlushResult {
		const dirty: Entry[] = [];
		for (const entry of Array.from(this.entries.values())) if (entry.dirty) dirty.push(entry);
		const before = this.blankBytes;
		const quiet: FlushResult = {
			compacted: false,
			blankBytesBefore: before,
			blankBytesAfter: before,
			compactionWarning: null,
		};
		if (!this.headerOk) {
			// No usable header in memory: either nothing is on disk yet, or the header
			// load() saw was not usable. Line 1 can only be produced by a rewrite, so a
			// rewrite is the fallback — but only AFTER finding out whether the file
			// appeared behind this handle's back.
			if (dirty.length === 0 && this.entries.size === 0) return quiet;

			return this.withLock(() => {
				this.adoptOrRewrite();

				return this.afterWrite(before);
			});
		}
		if (dirty.length === 0) return quiet;

		return this.withLock(() => {
			this.appendDirty();

			return this.afterWrite(before);
		});
	}

	// A write just landed: compact when the padding it left is worth a full rewrite
	// (AUTO COMPACTION in the header). Runs under the CALLER's lock, so no other writer
	// can slip between the write and the rewrite. A failure is reported, never thrown:
	// the records this flush() owed are already on disk.
	private afterWrite(blankBefore: number): FlushResult {
		const fileBytes = fs.statSync(this.file, { throwIfNoEntry: false })?.size ?? 0;
		const result: FlushResult = {
			compacted: false,
			blankBytesBefore: blankBefore,
			blankBytesAfter: this.blankBytes,
			compactionWarning: null,
		};
		if (this.blankBytes <= Math.max(COMPACT_MIN_BLANK_BYTES, COMPACT_BLANK_SHARE * fileBytes)) {
			// Below the threshold there is nothing left to reclaim — another writer's
			// compaction may have taken the padding this flag was set for — so a delayed
			// compaction is not pending any more.
			this.compactionDeferred = false;
			this.compactionBlockedAt = undefined;

			return result;
		}
		if (this.compactionBlockedAt !== undefined && this.blankBytes <= this.compactionBlockedAt) {
			// The same obstacle is still there and the padding has not grown since it failed:
			// another attempt would cost the same megabytes and fail the same way, and its
			// reason is already in `issues`.
			return result;
		}
		try {
			this.compactLocked();
		} catch (error) {
			const message = `${this.file} compaction deferred: ${error instanceof Error ? error.message : String(error)}`;
			this.issues.push(message);
			this.compactionDeferred = true;
			this.compactionBlockedAt = this.blankBytes;
			result.compactionWarning = message;

			return result;
		}
		this.compactionDeferred = false;
		this.compactionBlockedAt = undefined;
		result.compacted = true;
		result.blankBytesAfter = this.blankBytes;

		return result;
	}

	// No usable header in memory. A handle that loaded an ABSENT file has to look
	// again under the lock: another tool started on the same empty index and flushed
	// first, and rewriting now would write "our" index over its records — the two
	// tools would then erase each other's work on every run. The file that appeared
	// is loaded and merged like any other foreign write; the rewrite stays for the
	// case where there really is nothing usable on disk.
	private adoptOrRewrite(): void {
		if (fs.statSync(this.file, { throwIfNoEntry: false }) !== undefined) {
			// This handle's unsaved records are laid back on top by the reload. The file
			// is re-read even when this handle loaded it: a handle whose line 1 was not a
			// header would otherwise rewrite its view over whatever a writer that
			// repaired the header has appended since.
			this.reloadKeepingPending();
		}
		if (this.headerOk) {
			this.appendDirty();

			return;
		}
		this.rewrite(false);
	}

	// Another writer touched the file: every cached offset may now point into an
	// inode that is gone (a compact() renamed a fresh file into place) or into a line
	// it blanked (it appended to the same inode). Either way the file is re-read and
	// the offsets are rebuilt, keeping this handle's own unsaved records on top —
	// writing "blindly at the end" instead would leave a duplicate line for every
	// record, which load() would then report as an issue.
	private rebaseIfReplaced(): void {
		const stat = fs.statSync(this.file, { throwIfNoEntry: false });
		if (!stat || this.identity === undefined) return;
		if (this.identity.dev === stat.dev && this.identity.ino === stat.ino) return;
		this.reloadKeepingPending();
	}

	// Re-read the file and rebuild the offsets, with this handle's own unsaved
	// records on top. Callers hold the lock.
	private reloadKeepingPending(): void {
		const pending = Array.from(this.entries.entries()).filter(([, entry]) => entry.dirty);
		this.entries.clear();
		this.issues.length = 0;
		this.lineIssues = [];
		this.headerOk = false;
		this.firstLine = true;
		this.headerRootIssue = undefined;
		this.headerRoot = undefined;
		// The TOC this handle last wrote describes the file it is about to stop
		// describing: the re-read may adopt another writer's TOC, so the seal that
		// guards the next write is forgotten with the offsets.
		this.tocSeal = undefined;
		// The padding counter describes the file this handle loaded, not the one it is
		// about to read: load() counts the padding of the re-read lines itself.
		this.blankBytes = 0;
		this.load();
		if (this.headerRootIssue !== undefined) this.issues.unshift(this.headerRootIssue);
		for (const [rel, entry] of pending) {
			const fresh = this.entries.get(rel);
			if (fresh) {
				// This handle's version of the record is the one it is about to write.
				// The sections of the re-read line are decoded FIRST: its spans point into
				// that line, so an unread value left behind would be re-read at flush()
				// time and overwrite the value this handle just wrote. Sections this handle
				// never parsed come from the re-read file instead of being lost with the
				// line they pointed into.
				this.hydrate(fresh);
				const sections = { ...fresh.record.sections, ...entry.record.sections };
				// A section this handle deleted is still on the re-read line: the file's
				// copy must not come back and be written as if delete() had not happened.
				if (entry.removed) for (const name of Array.from(entry.removed)) delete sections[name];
				fresh.record = { ...entry.record, sections };
				fresh.spans = undefined;
				// The layout of the re-read line describes the sections of THAT line, not this
				// handle's version of them: the line is about to be written again, and its
				// spans are then taken from what lands on disk (see writeToc()).
				fresh.layout = undefined;
				fresh.dirty = true;
			} else {
				entry.offset = -1;
				entry.bytes = 0;
				entry.pad = 0;
				this.entries.set(rel, entry);
			}
		}
	}

	// Runs under the lock: the file size (and therefore every append offset) is
	// re-read here, never reused from an earlier flush().
	private appendDirty(): void {
		this.rebaseIfReplaced();
		let dirty = Array.from(this.entries.values()).filter((entry) => entry.dirty);
		if (dirty.length === 0) return;
		if (!this.headerOk) {
			// The rebase found a file whose line 1 is not a header: only a rewrite can
			// put a usable one in front of the records.
			this.rewrite(false);

			return;
		}
		// Same inode, different size: another writer appended to this very file and may
		// have blanked a line our cached offsets point into. Identity cannot see that,
		// so the size is checked before any offset is trusted.
		const current = fs.statSync(this.file, { throwIfNoEntry: false });
		if (current !== undefined && this.size !== undefined && current.size !== this.size) {
			this.reloadKeepingPending();
			dirty = Array.from(this.entries.values()).filter((entry) => entry.dirty);
			if (dirty.length === 0 || !this.headerOk) return;
		}
		const fd = fs.openSync(this.file, "r+");
		try {
			const stat = fs.fstatSync(fd);
			// Offsets are only meaningful for the file they were read from.
			const offsetsValid =
				this.identity !== undefined && this.identity.dev === stat.dev && this.identity.ino === stat.ino;
			// Appends land after the current end of file.
			let append = stat.size;
			let tailChecked = false;
			const ensureTailLf = (): void => {
				if (tailChecked) return;
				tailChecked = true;
				if (append === 0) return;
				const last = Buffer.allocUnsafe(1);
				fs.readSync(fd, last, 0, 1, append - 1);
				if (last[0] === LF) return;
				// The previous line lost its LF (a crash, or a hand edit): without this
				// the new record would be glued to it and both would be lost.
				writeAll(fd, "\n", append);
				append += 1;
			};
			for (const entry of dirty) {
				this.hydrate(entry); // the line is written whole: sections included
				const written = recordLineWithSpans(entry.record); // always ends with one LF
				const line = written.line;
				const content = line.slice(0, -1);
				// Byte length of the LINE WITHOUT its LF: that is what has to fit in the
				// old line's content region (`bytes - 1`), the LF stays where it is.
				const length = Buffer.byteLength(content, "utf8");
				const inPlace = offsetsValid && entry.offset >= 0 && length <= entry.bytes - 1;
				if (inPlace) {
					writeAll(fd, content, entry.offset);
					const pad = entry.bytes - 1 - length;
					if (pad > 0) writeAll(fd, " ".repeat(pad), entry.offset + length);
					writeAll(fd, "\n", entry.offset + entry.bytes - 1);
					// The padding this line already carried is either reused or overwritten:
					// the counter follows the line, it does not accumulate.
					this.blankBytes += pad - entry.pad;
					entry.pad = pad;
					append = Math.max(append, entry.offset + entry.bytes);
				} else {
					ensureTailLf();
					// CRASH SAFETY: the new line lands FIRST and the old one is blanked
					// after it, so a failure between the two writes leaves a duplicate
					// that load() resolves last-wins instead of no record at all.
					const at = append;
					writeAll(fd, line, at);
					append += length + 1;
					if (offsetsValid && entry.offset >= 0) {
						// Blank the old line but keep its LF: a space-only line is skipped
						// on load, and the offsets of every other line stay untouched.
						writeAll(fd, " ".repeat(entry.bytes - 1), entry.offset);
						writeAll(fd, "\n", entry.offset + entry.bytes - 1);
						// The old line is padding now, its LF too. Its own padding sits inside the
						// bytes just overwritten, so only what the line was is new.
						this.blankBytes += entry.bytes - entry.pad;
						entry.pad = 0;
					}
					entry.offset = at;
					entry.bytes = length + 1;
				}
				// The spans this writer produced describe the bytes above — the line it just
				// wrote, not the record in memory (see TOC in the header).
				entry.layout = written.spans;
				entry.fromToc = false;
				entry.dirty = false;
			}
			fs.fsyncSync(fd);
			this.size = fs.fstatSync(fd).size;
		} finally {
			fs.closeSync(fd);
		}
		// The offsets above are the file's layout now: the TOC is refreshed while the
		// lock still excludes every other writer (see TOC in the header).
		this.writeToc();
	}

	// `<file>.lock` around any write: created exclusively, removed in `finally`.
	private withLock<T>(work: () => T): T {
		const lock = `${this.file}.lock`;
		const fd = this.acquireLock(lock);
		try {
			return work();
		} finally {
			fs.closeSync(fd);
			fs.rmSync(lock, { force: true });
		}
	}

	private acquireLock(lock: string): number {
		fs.mkdirSync(path.dirname(lock), { recursive: true });
		const deadline = Date.now() + LOCK_TIMEOUT_MS;
		for (;;) {
			try {
				const fd = fs.openSync(lock, "wx");
				// The pid is what decides staleness for every other writer: a live process
				// holding the lock is never a leftover, however long it takes.
				writeAll(fd, `${process.pid}\n`, 0);

				return fd;
			} catch (error) {
				if (!hasCode(error, "EEXIST")) throw error;
				this.breakStaleLock(lock);
				if (Date.now() >= deadline) {
					throw new Error(`${lock} is held by another writer (waited ${LOCK_TIMEOUT_MS} ms)`);
				}
				sleep(LOCK_RETRY_MS);
			}
		}
	}

	// A lock file is a leftover when the process that wrote it is gone. A lock with
	// no readable pid (an older writer, or one killed between create and write) can
	// only be judged by its age.
	private breakStaleLock(lock: string): void {
		try {
			const stat = fs.statSync(lock, { throwIfNoEntry: false });
			if (!stat) return;
			const pid = readLockPid(lock);
			if (pid !== undefined) {
				if (processAlive(pid)) return;
				fs.rmSync(lock, { force: true });

				return;
			}
			if (Date.now() - stat.mtimeMs < LOCK_STALE_MS) return;
			fs.rmSync(lock, { force: true });
		} catch {
			// The holder may have released it between the stat and the removal.
		}
	}

	compact(): void {
		this.withLock(() => this.compactLocked());
	}

	// The rewrite itself, without taking the lock: flush() compacts under the lock it
	// already holds (see afterWrite).
	private compactLocked(): void {
		// A rewrite writes our in-memory view, and that view is only complete for
		// the file this handle loaded: another writer may have added records since
		// (or replaced the file entirely), and dropping them here would delete work
		// this handle never saw.
		const stat = fs.statSync(this.file, { throwIfNoEntry: false });
		if (
			stat !== undefined &&
			(this.identity === undefined ||
				this.identity.dev !== stat.dev ||
				this.identity.ino !== stat.ino ||
				this.size !== stat.size)
		) {
			this.reloadKeepingPending();
		}
		this.rewrite(true);
	}

	tombstones(): string[] {
		const out: string[] = [];
		for (const entry of Array.from(this.entries.values())) if (entry.record.deleted) out.push(entry.record.path);

		return out;
	}

	paths(): string[] {
		const out: string[] = [];
		for (const entry of Array.from(this.entries.values())) out.push(entry.record.path);

		return out;
	}

	stats(): IndexStats {
		const sections = new Set<string>();
		let records = 0;
		let dirty = 0;
		let tombstones = 0;
		// Content bytes of the lines already on disk: what a compacted file would keep.
		let live = 0;
		for (const entry of Array.from(this.entries.values())) {
			if (entry.dirty) dirty += 1;
			if (entry.record.deleted) tombstones += 1;
			else records += 1;
			// A record that is not on disk yet is not part of the file's size either.
			// Its LF belongs to the file a compaction writes, so only the padding goes.
			if (entry.offset >= 0) live += entry.bytes - entry.pad;
			for (const name of Object.keys(entry.record.sections)) sections.add(name);
			if (entry.spans) for (const name of Array.from(entry.spans.keys())) sections.add(name);
		}
		const stat = fs.statSync(this.file, { throwIfNoEntry: false });
		const fileBytes = stat ? stat.size : 0;
		const header = this.headerOk ? Buffer.byteLength(headerLine(this.root), "utf8") : 0;

		return {
			records,
			dirty,
			fileBytes,
			loadedBytes: this.size ?? 0,
			// Clamped: another writer may have blanked lines this handle still counts, and
			// `liveBytes <= fileBytes` is the invariant a caller reasons from.
			liveBytes: Math.min(live + header, fileBytes),
			blankBytes: this.blankBytes,
			tombstones,
			compactionPending: this.compactionDeferred,
			sections: Array.from(sections).sort(),
		};
	}

	tocInfo(): TocInfo {
		return { accepted: this.tocAccepted, rejected: this.tocRejected, fallbacks: this.spanFallbacks };
	}

	// Absolute or root-relative path in, posix root-relative path out. Both
	// spellings are accepted so a caller can hand over a walk() result or the
	// path it just linted.
	private rel(value: string): string {
		const abs = path.isAbsolute(value) ? value : path.resolve(this.rootAbs, value);

		return toPosix(path.relative(this.rootAbs, abs));
	}

	private entryFor(rel: string): Entry {
		const existing = this.entries.get(rel);
		if (existing) return existing;
		const entry: Entry = {
			record: { path: rel, mtimeMs: 0, size: 0, hash: "", deleted: false, sections: {} },
			dirty: false,
			offset: -1,
			bytes: 0,
			pad: 0,
			layout: undefined,
			spans: undefined,
			line: 0,
		};
		this.entries.set(rel, entry);

		return entry;
	}

	// The text of one record's line, straight from its recorded byte range. A
	// replaced file yields `undefined`: the offset points into an inode that is gone,
	// and reading the CURRENT file at that offset would decode a foreign line as if
	// it were this record.
	private lineText(entry: Entry): string | undefined {
		if (entry.offset < 0 || entry.bytes <= 0) return undefined;
		const fd = this.openSource();
		if (fd === undefined) return undefined;
		try {
			const buffer = Buffer.allocUnsafe(entry.bytes);
			const read = fs.readSync(fd, buffer, 0, entry.bytes, entry.offset);

			return buffer.subarray(0, read).toString("utf8");
		} catch {
			return undefined;
		}
	}

	// The bytes of ONE section value, straight from the offsets the TOC/scan recorded
	// for it (BYTE offsets inside the line, see TOC in the header). Reading the range
	// instead of the whole line is what keeps a section read cheap on a line whose
	// other sections are megabytes of another tool's facts.
	private spanText(entry: Entry, span: Span): string | undefined {
		if (entry.offset < 0) return undefined;
		const length = span.to - span.from;
		if (length <= 0) return "";
		const fd = this.openSource();
		if (fd === undefined) return undefined;
		try {
			const buffer = Buffer.allocUnsafe(length);
			const read = fs.readSync(fd, buffer, 0, length, entry.offset + span.from);

			return buffer.subarray(0, read).toString("utf8");
		} catch {
			return undefined;
		}
	}

	// Count of a record's sections without decoding any of them.
	private sectionCount(entry: Entry): number {
		return Object.keys(entry.record.sections).length + (entry.spans?.size ?? 0);
	}

	// The file open for reading, re-used across calls: reading N section values must
	// not pay N open/close pairs. Offsets are only meaningful for the inode they were
	// read from, so a replaced file yields no handle and the caller decodes instead.
	private openSource(): number | undefined {
		if (this.reader) {
			// The cached descriptor is only usable while it still names the inode the
			// offsets belong to. rewrite() caches the OLD file and renames a new one into
			// place right after, and another writer's compact() does the same behind our
			// back: reading at the new offsets through the old descriptor would decode a
			// foreign line as if it were this record.
			if (
				this.identity !== undefined &&
				this.reader.dev === this.identity.dev &&
				this.reader.ino === this.identity.ino
			) {
				return this.reader.fd;
			}
			this.closeReader();
		}
		if (this.identity === undefined) return undefined;
		try {
			const fd = fs.openSync(this.file, "r");
			const stat = fs.fstatSync(fd);
			if (this.identity.dev !== stat.dev || this.identity.ino !== stat.ino) {
				fs.closeSync(fd);

				return undefined;
			}
			this.reader = { fd, dev: stat.dev, ino: stat.ino };

			return fd;
		} catch {
			return undefined;
		}
	}

	// Drop the cached read descriptor: the next read opens the file again.
	private closeReader(): void {
		if (!this.reader) return;
		try {
			fs.closeSync(this.reader.fd);
		} catch {
			// Already closed or unmounted: nothing left to release.
		}
		this.reader = undefined;
	}

	// One record's line exactly as it sits on disk, without the padding an in-place
	// rewrite may have left after it, and with a single LF.
	private rawLine(source: number | undefined, entry: Entry): Buffer | undefined {
		if (source === undefined || entry.offset < 0 || entry.bytes <= 0) return undefined;
		const buffer = Buffer.allocUnsafe(entry.bytes);
		let read: number;
		try {
			read = fs.readSync(source, buffer, 0, entry.bytes, entry.offset);
		} catch {
			return undefined;
		}
		let end = read;
		while (end > 0 && (buffer[end - 1] === 0x0a || buffer[end - 1] === 0x20)) end -= 1;
		if (end === 0) return undefined;

		return Buffer.concat([buffer.subarray(0, end), Buffer.from([0x0a])]);
	}

	// Decode ONE unparsed section value of a record. Everything else in the line
	// stays unread — that is the point of the spans.
	private hydrateSection(entry: Entry, name: string): void {
		const span = entry.spans?.get(name);
		if (span === undefined) {
			// A record from a TOC that has values left to read but no span for THIS one: it
			// may still be in the line (a TOC written by a handle that had already read it,
			// an older writer, a hand edit). Answering `undefined` here is what made a TOC
			// that lost an offset look like a record without that section.
			this.recoverSection(entry, name);

			return;
		}
		entry.spans?.delete(name);
		// An empty map must read as "nothing left to read": hydrate() would otherwise
		// re-read the line and bring back a section this handle already deleted.
		if (entry.spans?.size === 0) entry.spans = undefined;
		const text = this.spanText(entry, span);
		if (text === undefined) return;
		const value = parseOrNull(text);
		if (value === undefined) {
			this.issues.push(`${this.file}:${entry.line} malformed section "${name}"`);
			this.recoverSection(entry, name);

			return;
		}
		entry.record.sections[name] = value as JsonValue;
	}

	// The span did not decode or was not there at all: decode the line this record points
	// at and take the value from it. Reported once per record and section — a TOC that
	// describes its file incompletely must not turn into silent `undefined`s.
	private recoverSection(entry: Entry, name: string): void {
		// Only a record that came out of a TOC can be missing a span it should have: a line
		// this handle scanned carries spans for exactly the sections it has, and answering
		// `undefined` for the rest is the correct answer rather than a recovery.
		if (entry.fromToc !== true || entry.offset < 0) return;
		if (entry.removed?.has(name) === true) return;
		// Already in memory (a value this handle read, wrote or found): nothing to recover.
		if (name in entry.record.sections) return;
		const decoded = this.decodeLine(entry);
		if (decoded === undefined) return;
		const parsed = decoded.record;
		// The line has been read: its real layout replaces whatever the TOC said about it,
		// so a TOC that lost an offset is repaired by the next write instead of outliving
		// every reader that worked around it.
		entry.layout = decoded.layout;
		// Every section the line holds and this handle does not already have in memory
		// (a value it wrote, or one it deleted) is taken from the line; after that the
		// whole record is decoded and no span is left to miss.
		for (const [section, value] of Object.entries(parsed.sections)) {
			if (entry.removed?.has(section) === true) continue;
			if (section in entry.record.sections) continue;
			entry.record.sections[section] = value;
		}
		// The line is decoded now: no span is left to miss, and the next question about this
		// record (for a section that turns out not to be in it) is answered from memory
		// instead of paying for the same line again.
		entry.spans = undefined;
		entry.fromToc = false;
		// Only a value that IS in the line and reached this handle as `undefined` is a
		// diagnostic. A section the record does not carry at all is a normal answer, and
		// saying so on every miss would drown the issues that mean something.
		if (!(name in parsed.sections)) return;
		this.spanFallbacks += 1;
		// A diagnostic of this handle, not of the line: the next reader of the same bytes
		// may have a TOC that does carry the span, so it is not written into the TOC.
		this.issues.push(`${this.file}:${entry.line} no span for section "${name}" — the line was decoded instead`);
	}

	// The record a line holds, read whole, and the layout of the bytes it was read from.
	// `undefined` when the line cannot be used (the caller then has nothing to recover and
	// says nothing).
	private decodeLine(entry: Entry): { record: FileRecord; layout: Map<string, Span> | undefined } | undefined {
		const text = this.lineText(entry);
		if (text === undefined) return undefined;
		const parsed = parseOrNull(text.trimEnd());
		const record = parsed === undefined ? null : parseRecord(parsed);
		if (record === null) {
			this.issues.push(`${this.file}:${entry.line} malformed record`);

			return undefined;
		}

		return { record, layout: layoutOf(text) };
	}

	// Decode every section of a record: needed when the whole line is about to be
	// written again.
	private hydrate(entry: Entry): void {
		const pending = entry.spans;
		if (!pending) return;
		entry.spans = undefined;
		const decoded = this.decodeLine(entry);
		if (decoded === undefined) return;
		// Only the sections that were still unread come from the file: a section this
		// handle deleted is not in `pending` and must not be brought back.
		for (const [name, value] of Object.entries(decoded.record.sections))
			if (pending.has(name)) entry.record.sections[name] = value;
	}

	// The one decision scan() and status() share: stat first, hash only when the
	// stat moved or there is no record. Section data is never touched.
	private refresh(rel: string): FileStatus {
		let stat: fs.Stats;
		try {
			stat = fs.statSync(path.join(this.rootAbs, rel));
		} catch (error) {
			if (hasCode(error, "ENOENT") || hasCode(error, "ENOTDIR")) return this.markMissing(rel);

			return "unknown";
		}
		if (!stat.isFile()) return "unknown";
		const entry = this.entries.get(rel);
		if (entry && !entry.record.deleted && entry.record.mtimeMs === stat.mtimeMs && entry.record.size === stat.size) {
			return "unchanged";
		}
		const hash = hashFile(path.join(this.rootAbs, rel));
		if (hash === undefined) return "unknown";
		if (!entry || entry.record.deleted) {
			// A tombstoned file that comes back with the SAME content keeps its sections:
			// the facts describe bytes that never really moved. A re-created file with
			// different content gets none — the old sections describe a file that is
			// gone, and a tool that read them would report facts about other bytes.
			const kept = entry !== undefined && entry.record.hash === hash ? entry : undefined;
			if (kept?.spans) this.hydrate(kept);
			this.entries.set(rel, {
				record: {
					path: rel,
					mtimeMs: stat.mtimeMs,
					size: stat.size,
					hash,
					deleted: false,
					sections: kept ? kept.record.sections : {},
				},
				dirty: true,
				offset: entry ? entry.offset : -1,
				bytes: entry ? entry.bytes : 0,
				// The line itself does not move here: whatever padding it carries stays,
				// and the counter already knows about it.
				pad: entry ? entry.pad : 0,
				// The spans of the old line describe sections this record may no longer
				// carry (only the kept ones survive): the layout is taken from the line this
				// handle writes, on the next flush().
				layout: undefined,
				spans: undefined,
				line: 0,
			});

			return "added";
		}
		// A record created by section().set() has no content hash yet: the file was
		// never seen, so this is its first sighting, not a change.
		const firstSighting = entry.record.hash === "";
		entry.record.mtimeMs = stat.mtimeMs;
		entry.record.size = stat.size;
		entry.record.hash = hash;
		entry.dirty = true;

		return firstSighting ? "added" : "changed";
	}

	private markMissing(rel: string): FileStatus {
		const entry = this.entries.get(rel);
		if (!entry) return "unknown";
		if (!entry.record.deleted) {
			// The tombstone keeps its "x" on purpose: the product that owns that
			// section decides later whether its facts are stale.
			entry.record.deleted = true;
			entry.dirty = true;
		}

		return "removed";
	}

	// Full rewrite through `<file>.tmp` + rename. Used by compact() and as the
	// flush() fallback when there is no header to append to. Callers hold the lock.
	private rewrite(compact: boolean): void {
		const tmp = `${this.file}.tmp`;
		fs.mkdirSync(path.dirname(this.file), { recursive: true });
		// A descriptor kept by an earlier read names the file this rewrite is about to
		// replace.
		this.closeReader();
		const kept = new Set<Entry>();
		// Lines whose sections were never parsed are copied from the old file as the
		// bytes they already are: compaction must not decode megabytes of another
		// tool's facts just to write them back. The copy is only legal while the
		// cached offsets still point into the current inode.
		const source = this.openSource();
		try {
			const fd = fs.openSync(tmp, "w");
			try {
				const header = headerLine(this.root);
				writeAll(fd, header, 0);
				let at = Buffer.byteLength(header, "utf8");
				for (const entry of Array.from(this.entries.values())) {
					// A tombstone is dropped only when it holds nothing worth keeping: one
					// that still carries section data stays, because the tool that owns
					// those facts may have been absent from the run that tombstoned it.
					if (compact && entry.record.deleted && this.sectionCount(entry) === 0) continue;
					// A line this handle does not owe a rewrite is copied as the bytes it already
					// is: compaction must not decode megabytes of another tool's facts just to
					// write them back — and re-serialising a decoded value would restate its
					// numbers (`1.0`, `1e-7`) instead of keeping the bytes the tool wrote.
					const raw = !entry.dirty ? this.rawLine(source, entry) : undefined;
					if (raw) {
						writeAll(fd, raw, at);
						entry.offset = at;
						entry.bytes = raw.length;
						entry.pad = 0;
						at += raw.length;
						kept.add(entry);
						continue;
					}
					this.hydrate(entry);
					const written = recordLineWithSpans(entry.record);
					const line = written.line;
					writeAll(fd, line, at);
					entry.offset = at;
					entry.bytes = Buffer.byteLength(line, "utf8");
					entry.pad = 0;
					entry.layout = written.spans;
					entry.fromToc = false;
					at += entry.bytes;
					kept.add(entry);
				}
				fs.fsyncSync(fd);
			} finally {
				fs.closeSync(fd);
			}
			fs.renameSync(tmp, this.file);
		} catch (error) {
			// The loop has already moved the offsets of the records it copied to the layout
			// of `<file>.tmp` while the real file was NOT renamed over: a flush() trusting
			// those offsets would rewrite bytes that belong to somebody else's lines.
			try {
				fs.rmSync(tmp, { force: true });
			} catch {
				// Best effort: an obstacle that cannot be removed (a directory, a read-only
				// cache) is also what made the rewrite fail.
			}
			// No cached offset may outlive the file it was read from: identity is what
			// appendDirty() compares against to allow an in-place write, so it goes first,
			// even if the re-read below cannot run at all.
			this.identity = undefined;
			this.size = undefined;
			try {
				// Read again the file that was NOT replaced: its line spans, its padding count
				// and the offsets of every record then describe the disk, with this handle's
				// unsaved records laid back on top of them.
				this.reloadKeepingPending();
			} catch {
				// Nothing readable: appending after the header is all that is left, which is
				// the state identity === undefined already describes.
			}
			throw error;
		}
		// Only now, with the new inode in place, does the layout above describe the file:
		// a record dropped or de-dirtied before this point exists only in `<file>.tmp`.
		for (const [rel, entry] of Array.from(this.entries)) if (!kept.has(entry)) this.entries.delete(rel);
		for (const entry of Array.from(kept)) entry.dirty = false;
		this.headerOk = true;
		// This rewrite wrote every line: the diagnostics the old lines produced
		// describe text that is no longer in the file.
		this.lineIssues = [];
		// Every line on disk is one this rewrite wrote: whatever padding the old file
		// carried is gone with it.
		this.blankBytes = 0;
		this.compactionDeferred = false;
		// The backoff guards against retrying a rewrite that just failed at this padding.
		// The file this one replaced is gone by now, padding and all, so a later write has
		// nothing left to back off from: without this, an explicit `compact()` that fails
		// once would mute every auto compaction until the file grew past that size again.
		this.compactionBlockedAt = undefined;
		// The rename put a NEW inode in place: the offsets written above belong to
		// it, so the identity and the size have to follow.
		const stat = fs.statSync(this.file, { throwIfNoEntry: false });
		if (stat) {
			this.identity = { dev: stat.dev, ino: stat.ino };
			this.size = stat.size;
		}
		fsyncDir(path.dirname(this.file));
		// Every line is where this rewrite put it: the TOC describes the new inode.
		this.writeToc();
	}

	// One pass, chunked: a fixed buffer is decoded line by line, so memory is
	// bounded by the longest single line, not by the file.
	private load(): void {
		// The TOC first: on a big index the scan below is the dominant opening cost, and
		// the TOC is that scan's own result (see TOC in the header).
		if (this.loadToc()) return;
		let fd: number;
		try {
			fd = fs.openSync(this.file, "r");
		} catch {
			// No index yet: the first flush()/compact() writes a fresh file.
			return;
		}
		this.closeReader();
		try {
			const stat = fs.fstatSync(fd);
			// The offsets recorded below are offsets INTO THIS inode, and the size is
			// the baseline appendDirty() compares against to notice a same-inode append
			// by another writer.
			this.identity = { dev: stat.dev, ino: stat.ino };
			this.size = stat.size;
			const chunk = Buffer.allocUnsafe(READ_CHUNK);
			let carry: Buffer[] = [];
			let carryLength = 0;
			let lineNumber = 1;
			let lineStart = 0;
			let readStart = 0;
			for (;;) {
				const read = fs.readSync(fd, chunk, 0, chunk.length, null);
				if (read <= 0) break;
				let from = 0;
				for (let i = 0; i < read; i += 1) {
					if (chunk[i] !== LF) continue;
					const piece = chunk.subarray(from, i);
					const line = carryLength === 0 ? piece : Buffer.concat([...carry, piece]);
					this.accept(line.toString("utf8"), lineStart, readStart + i - lineStart + 1, lineNumber);
					lineNumber += 1;
					lineStart = readStart + i + 1;
					carry = [];
					carryLength = 0;
					from = i + 1;
				}
				if (from < read) {
					carry.push(Buffer.from(chunk.subarray(from, read)));
					carryLength += read - from;
				}
				readStart += read;
			}
			if (carryLength > 0) {
				this.accept(Buffer.concat(carry).toString("utf8"), lineStart, carryLength + 1, lineNumber);
			}
		} finally {
			fs.closeSync(fd);
		}
		// A TOC that was there and was not usable is worth a diagnostic: it costs this reader
		// the scan below, and the writer that produced it a second look.
		if (this.tocRejected !== undefined && !this.tocRoutine)
			this.issues.push(`${this.file}: ${this.tocRejected} — the TOC was ignored and the file was scanned`);
	}

	// Adopt `<file>.toc.json` when it describes exactly the file on disk: the scan is
	// the authority, the TOC only its cached result (see TOC in the header). Answers
	// false — with this handle untouched — for a missing, damaged, foreign or
	// differently-sealed TOC, and the caller decodes the file line by line instead.
	private loadToc(): boolean {
		let raw: string;
		try {
			raw = fs.readFileSync(`${this.file}${TOC_SUFFIX}`, "utf8");
		} catch {
			// No TOC is not a rejection: a file nobody cached yet is the normal first open.
			return false;
		}
		const toc: unknown = parseOrNull(raw);
		if (!isPlainObject(toc) || toc.v !== TOC_VERSION) return this.rejectToc("the TOC has an unknown shape");
		if (typeof toc.root !== "string" || path.resolve(toc.root) !== this.rootAbs)
			return this.rejectToc("the TOC belongs to another root");
		const seal = toc.seal;
		if (!isPlainObject(seal) || typeof seal.bytes !== "number" || typeof seal.mtimeMs !== "number")
			return this.rejectToc("the TOC has no seal");
		const stat = fs.statSync(this.file, { throwIfNoEntry: false });
		// The routine case: someone appended, compacted or rewrote the file since the TOC was
		// written. Not damage, just a cache that is out of date.
		if (stat === undefined || stat.size !== seal.bytes || stat.mtimeMs !== seal.mtimeMs)
			return this.rejectToc("the file is not the one the TOC describes", true);
		if (toc.hd !== true || typeof toc.headerRoot !== "string" || !Array.isArray(toc.records))
			return this.rejectToc("the TOC has an unknown shape");
		// Everything is validated BEFORE any state is touched: a TOC that turns out to be
		// unusable halfway must leave this handle exactly as load() found it, because the
		// scan that follows fills the entries itself.
		const records: Entry[] = [];
		for (const item of toc.records) {
			const entry = tocEntry(item);
			if (entry === undefined || entry.offset + entry.bytes > stat.size)
				return this.rejectToc("the TOC has a record outside the file");
			records.push(entry);
		}
		// Shape, seal and bounds are not enough: a writer that stamped a correct seal on a
		// wrong layout is exactly what this reader has to refuse. A sample of the records is
		// decoded both ways before the TOC is adopted.
		const wrong = this.spotCheck(records, stat);
		if (wrong !== undefined) return this.rejectToc(wrong);
		this.entries.clear();
		this.issues.length = 0;
		this.lineIssues = [];
		this.headerOk = true;
		this.headerRoot = toc.headerRoot;
		this.firstLine = false;
		this.headerRootIssue =
			path.resolve(toc.headerRoot) !== this.rootAbs
				? `${this.file}:1 header root "${toc.headerRoot}" differs from the opened root "${this.root}"`
				: undefined;
		// The padding a scan of this file counted when the TOC was written: it describes
		// the same bytes, blanked lines and shortened tails included.
		this.blankBytes = typeof toc.blankBytes === "number" && Number.isFinite(toc.blankBytes) ? toc.blankBytes : 0;
		this.identity = { dev: stat.dev, ino: stat.ino };
		this.size = stat.size;
		for (const entry of records) this.entries.set(entry.record.path, entry);
		// The diagnostics that scan produced (a malformed or duplicate line, an unknown
		// member) are not recomputed here: without them a TOC-backed handle would report
		// fewer `issues` than the very file it describes.
		if (Array.isArray(toc.issues))
			for (const issue of toc.issues)
				if (typeof issue === "string") {
					this.issues.push(issue);
					this.lineIssues.push(issue);
				}

		this.tocAccepted = records.length;
		this.tocRejected = undefined;
		this.tocRoutine = false;

		return true;
	}

	// Remember why a TOC was not used, for tocInfo() and for the diagnostic load() adds
	// once the scan that replaces it is done. `routine` marks the rejections that are the
	// normal course of business — a file another writer appended to — and those cost no
	// diagnostic: a diagnostic has to mean something.
	private rejectToc(reason: string, routine = false): false {
		this.tocRejected = reason;
		this.tocRoutine = routine;

		return false;
	}

	// The offsets of a sample of records, checked against the bytes they point at: every
	// span of the sample must sit inside its line and decode to the value that line holds
	// under that name. Cheap next to the scan it replaces (a handful of records, chosen by
	// position and by shortness, never by length) and enough to refuse a TOC whose offsets
	// drifted — a stale TOC has a stale seal anyway, this catches the one that lies while
	// looking right.
	private spotCheck(records: Entry[], stat: fs.Stats): string | undefined {
		const described = records.filter((entry) => entry.spans !== undefined && entry.spans.size > 0);
		if (described.length === 0) return undefined;
		const sample: Entry[] = [described[0], described[Math.floor(described.length / 2)], described[described.length - 1]];
		for (const entry of [...described].sort((a, b) => a.bytes - b.bytes).slice(0, SPOT_CHECK_RECORDS))
			if (!sample.includes(entry)) sample.push(entry);
		let fd: number | undefined;
		try {
			for (const entry of sample) {
				if (entry.offset + entry.bytes > stat.size)
					return `the record of "${entry.record.path}" lies outside the file`;
				fd ??= fs.openSync(this.file, "r");
				const wrong =
					entry.bytes <= SPOT_CHECK_WHOLE_BYTES ? this.checkWholeRecord(fd, entry) : this.checkSpanBounds(fd, entry);
				if (wrong !== undefined) return wrong;
			}
		} catch {
			return "the file cannot be read";
		} finally {
			if (fd !== undefined) fs.closeSync(fd);
		}

		return undefined;
	}

	// Every span of this record cut out of its line and compared with the value the whole
	// line holds under that name: the exact check, affordable on a short record.
	private checkWholeRecord(fd: number, entry: Entry): string | undefined {
		const line = this.readWindow(fd, entry.offset, entry.bytes);
		const parsed = parseOrNull(line.toString("utf8").trimEnd());
		if (!isPlainObject(parsed) || !isPlainObject(parsed.x)) return `the record of "${entry.record.path}" does not decode`;
		const sections = parsed.x;
		for (const [name, span] of Array.from(entry.spans ?? [])) {
			if (!(name in sections)) return `the record of "${entry.record.path}" has no section "${name}"`;
			const value = parseOrNull(line.subarray(span.from, span.to).toString("utf8"));
			if (JSON.stringify(value) !== JSON.stringify(sections[name]))
				return `the TOC has a wrong span for section "${name}" of "${entry.record.path}"`;
		}

		return undefined;
	}

	// The same verdict for a record too long to parse on every open, from a handful of
	// bytes per section: a value always begins right after `"<name>":` and ends on a
	// comma or a closing brace, and no shifted or stale offset lands there by accident.
	private checkSpanBounds(fd: number, entry: Entry): string | undefined {
		for (const [name, span] of Array.from(entry.spans ?? [])) {
			if (span.from <= 0 || span.from >= span.to || span.to >= entry.bytes)
				return `the TOC has a span outside the line of "${entry.record.path}"`;
			const key = Buffer.from(`"${name}":`);
			const before = this.readWindow(fd, entry.offset + span.from - key.length, key.length);
			if (!before.equals(key)) return `the TOC has a wrong span for section "${name}" of "${entry.record.path}"`;
			const after = this.readWindow(fd, entry.offset + span.to, 1)[0];
			if (after !== COMMA && after !== CLOSE_BRACE)
				return `the TOC has a wrong span for section "${name}" of "${entry.record.path}"`;
		}

		return undefined;
	}

	private readWindow(fd: number, at: number, length: number): Buffer {
		const buffer = Buffer.allocUnsafe(length);
		const read = fs.readSync(fd, buffer, 0, length, at);

		return buffer.subarray(0, read);
	}

	// Refresh `<file>.toc.json` from this handle's view of the file. Called by every
	// write path while the caller still holds the lock, so the TOC and the lines it
	// describes come from one writer. Never throws: a TOC that cannot be written costs
	// the next reader one scan and nothing else.
	private writeToc(): void {
		if (!this.headerOk) return;
		const stat = fs.statSync(this.file, { throwIfNoEntry: false });
		if (stat === undefined) return;
		const seal = `${stat.size}:${stat.mtimeMs}`;
		// One mutation can run two write paths (appendDirty after a failed header went
		// through rewrite): an unchanged file cannot have a changed layout.
		if (this.tocSeal === seal) return;
		const records: Record<string, unknown>[] = [];
		for (const entry of Array.from(this.entries.values())) {
			if (entry.offset < 0 || entry.bytes <= 0) continue;
			const item: Record<string, unknown> = {
				p: entry.record.path,
				m: entry.record.mtimeMs,
				s: entry.record.size,
				h: entry.record.hash,
				o: entry.offset,
				b: entry.bytes,
			};
			if (entry.record.deleted) item.d = true;
			if (entry.pad > 0) item.pad = entry.pad;
			// The spans describe the LINE ON DISK, never the values this handle holds in
			// memory: `entry.spans` is the set of sections still unread, so persisting it
			// dropped the offsets of every section the writer had already read — the next
			// reader then found no offset and answered `undefined` for a value that was
			// right there in the line (see TOC in the header).
			// `entry.layout` is the layout of the bytes this handle last saw for the record:
			// captured from the scan, from the adopted TOC, or from the line this handle
			// wrote (appendDirty/rewrite). Only a record whose layout was never captured —
			// a line written by someone else, or one this handle only touched in a way that
			// left the line alone — is read back to derive it.
			const spans = entry.layout ?? (this.sectionCount(entry) > 0 ? this.lineSpans(entry) : undefined);
			if (spans !== undefined && spans.size > 0) {
				const x: Record<string, [number, number]> = {};
				for (const [name, span] of Array.from(spans)) x[name] = [span.from, span.to];
				item.x = x;
			}
			records.push(item);
		}
		const file = `${this.file}${TOC_SUFFIX}`;
		const tmp = `${file}.tmp`;
		const toc = {
			v: TOC_VERSION,
			root: this.root,
			hd: true,
			headerRoot: this.headerRoot ?? this.root,
			blankBytes: this.blankBytes,
			...(this.lineIssues.length > 0 ? { issues: [...this.lineIssues] } : {}),
			seal: { bytes: stat.size, mtimeMs: stat.mtimeMs },
			records,
		};
		try {
			fs.writeFileSync(tmp, JSON.stringify(toc));
			fs.renameSync(tmp, file);
			this.tocSeal = seal;
		} catch {
			// A read-only cache or a full disk: the file itself is already written, and the
			// scan path keeps every answer correct.
			try {
				fs.rmSync(tmp, { force: true });
			} catch {
				// Best effort: an obstacle that cannot be removed is what made this fail.
			}
		}
	}

	// The section spans of a line already on disk: the offsets of the bytes that are
	// really there, for a record whose layout this handle never captured.
	private lineSpans(entry: Entry): Map<string, Span> | undefined {
		const text = this.lineText(entry);
		if (text === undefined) return undefined;

		return layoutOf(text);
	}

	// A diagnostic about one line of the file: reported on the handle AND remembered as
	// reproducible by reading the file again, so the TOC can hand it to the next reader
	// instead of letting it vanish with the scan that found it.
	private report(issue: string): void {
		this.issues.push(issue);
		this.lineIssues.push(issue);
	}

	private accept(text: string, start: number, bytes: number, lineNumber: number): void {
		if (text.trim() === "") {
			// An empty line, or a whole line an in-place rewrite blanked: the whole byte
			// range is padding now, its LF included (compact() does not write that line
			// back at all). The first line is not counted: a file whose line 1 is blank has
			// no header, and that case is repaired by a rewrite anyway.
			if (!this.firstLine) this.blankBytes += bytes;

			return;
		}
		if (this.firstLine) {
			this.firstLine = false;
			const header: unknown = parseOrNull(text);
			if (isPlainObject(header) && header.v === 1 && typeof header.root === "string") {
				this.headerOk = true;
				this.headerRoot = header.root;
				if (path.resolve(header.root) !== this.rootAbs) {
					this.headerRootIssue = `${this.file}:${lineNumber} header root "${header.root}" differs from the opened root "${this.root}"`;
				}

				return;
			}
			this.report(`${this.file}:${lineNumber} malformed header`);

			return;
		}
		const split = splitRecordLine(text);
		if (split === undefined) {
			this.report(`${this.file}:${lineNumber} malformed line`);

			return;
		}
		const record = parseRecord(split.common);
		if (record === null) {
			this.report(`${this.file}:${lineNumber} malformed record`);

			return;
		}
		for (const member of unknownMembers(split.common))
			this.report(`${this.file}:${lineNumber} unknown member "${member}"`);
		if (this.entries.has(record.path)) {
			this.report(`${this.file}:${lineNumber} duplicate record for "${record.path}"`);
		}
		const pad = text.length - text.trimEnd().length;
		this.blankBytes += pad;
		const spans = split.spans === undefined ? undefined : toByteSpans(text, split.spans);
		// A line with more than one top-level "x" has no layout a reader may trust: its
		// values are still read whole (above), but no offsets are handed on.
		if (spans === undefined && memberOffsets(text, "x")?.ambiguous === true)
			this.report(`${this.file}:${lineNumber} several "x" members`);
		this.entries.set(record.path, {
			record,
			dirty: false,
			offset: start,
			bytes,
			// Padding sits INSIDE the line's byte range, so it is measured here and kept
			// with the entry instead of being re-read on every stats() call. Padding is
			// ASCII spaces written by this module, so the character count is the byte count.
			pad,
			// The scan reads the line as it is on disk: its offsets ARE the layout. A COPY,
			// because `spans` is the set of values still to read and a read deletes from it —
			// one map for both roles loses the offsets of every section that was read.
			layout: spans === undefined ? undefined : new Map(spans),
			spans,
			line: lineNumber,
		});
	}
}

/** Open (or lazily create) the index `options.file` for `options.root`. */
const openIndex = (options: OpenOptions): FileIndex => new JsonlFileIndex(options);

export { openIndex };
