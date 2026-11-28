import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
	forgetIndexes,
	hashJson,
	hashSnapshot,
	openIndexSection,
	planSection,
	pruneSection,
	resolveIndexFile,
	toolFingerprint,
	writeSection,
} from "../node/index-cache";
import { openIndex } from "../node/file-index";
import type { FlushResult, IndexStats } from "../node/file-index";
import type { IndexHandle, Json } from "../node/index-cache";

// ── THE SECTION SIDE OF THE FILE INDEX ─────────────────────────────────────
//
// The index itself is tested in index.test.ts / rebase.test.ts. What is tested
// here is the contract the scanners rely on: which records are still usable, what
// makes one stale, what the fingerprint is built from, and that a broken index
// never reaches the caller as an exception.
//
// A fake handle covers the decisions (what is stale, what a write costs, what a
// held lock turns into); the opening tests use a real index file, because that is
// where the cold path, the foreign header and the per-process cache actually live.

type Status = "unchanged" | "changed" | "added" | "removed" | "unknown";

// What the fake index says every file looks like: one stat for every path, so that a
// value written through it and a plan over it agree. A test that needs a change to be
// visible sets a status, or a stamp (see `section-stamp.test.ts` for the real thing).
const STAMP = { mtimeMs: 1_000, size: 24 };

type Fake = {
	handle: IndexHandle;
	records: Map<string, { [key: string]: Json }>;
	setStatus: (file: string, status: Status) => void;
	// Paths whose record is a tombstone: the fake never tombstones on its own.
	gone: Set<string>;
};

// What a flush that compacted nothing answers.
const quiet = (): FlushResult => ({
	compacted: false,
	blankBytesBefore: 0,
	blankBytesAfter: 0,
	compactionWarning: null,
});

const fakeIndex = (options: { issues?: string[]; flushError?: Error; compactionWarning?: string } = {}): Fake => {
	const records = new Map<string, { [key: string]: Json }>();
	const statuses = new Map<string, Status>();
	const gone = new Set<string>();
	const issues = options.issues ?? [];

	const handle: IndexHandle = {
		root: "/nowhere",
		get issues() {
			return issues;
		},
		status: (file: string): Status => statuses.get(file) ?? "unchanged",
		liveStat: (): { mtimeMs: number; size: number } => STAMP,
		section: <T extends Json>(name: string) => ({
			get: (file: string): T | undefined => {
				const record = records.get(file);

				return record ? (record[name] as T | undefined) : undefined;
			},
			set: (file: string, value: T): void => {
				const record = records.get(file) ?? {};
				record[name] = value;
				records.set(file, record);
			},
			delete: (file: string): boolean => {
				const record = records.get(file);
				if (!record) return false;
				if (!(name in record)) return false;
				delete record[name];
				if (Object.keys(record).length === 0) records.delete(file);

				return true;
			},
		}),
		tombstones: (): string[] => Array.from(gone),
		paths: (): string[] => Array.from(new Set([...records.keys(), ...gone])),
		stats: (): IndexStats => ({
			records: records.size,
			dirty: 0,
			fileBytes: 0,
			liveBytes: 0,
			blankBytes: 0,
			tombstones: gone.size,
			compactionPending: false,
			sections: [],
		}),
		flush: (): FlushResult => {
			if (options.flushError) throw options.flushError;

			return { ...quiet(), compactionWarning: options.compactionWarning ?? null };
		},
	};

	return {
		handle,
		records,
		gone,
		setStatus: (file, status) => statuses.set(file, status),
	};
};

const scratch: string[] = [];

const stand = (): { root: string; file: string } => {
	const base = fs.mkdtempSync(path.join(os.tmpdir(), "utils-index-cache-"));
	scratch.push(base);
	const root = path.join(base, "root");
	fs.mkdirSync(root, { recursive: true });

	return { root, file: path.join(base, "index.jsonl") };
};

const write = (root: string, rel: string, content: string): string => {
	const abs = path.join(root, rel);
	fs.mkdirSync(path.dirname(abs), { recursive: true });
	fs.writeFileSync(abs, content);

	return abs;
};

afterEach(() => {
	forgetIndexes();
	for (const dir of scratch.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe("where the index is", () => {
	it("defaults to the turbo cache under the root", () => {
		expect(resolveIndexFile({ root: "/repo" })).toBe(path.resolve("/repo/.turbo/md-code/file-index.jsonl"));
		expect(resolveIndexFile({ root: "/repo", option: true })).toBe(
			path.resolve("/repo/.turbo/md-code/file-index.jsonl"),
		);
	});

	it("honours a path, absolute or root-relative, and refuses to read `off` as a path", () => {
		expect(resolveIndexFile({ root: "/repo", option: "tmp/idx.jsonl" })).toBe(path.resolve("/repo/tmp/idx.jsonl"));
		expect(resolveIndexFile({ root: "/repo", option: "/elsewhere/idx.jsonl" })).toBe("/elsewhere/idx.jsonl");
		for (const option of ["off", "OFF", "none", "false"]) {
			expect(resolveIndexFile({ root: "/repo", option })).toBeNull();
		}
		expect(resolveIndexFile({ root: "/repo", option: false })).toBeNull();
	});
});

describe("what makes a record stale", () => {
	const file = "/repo/a.ts";
	const tool = toolFingerprint({ version: "1.0.0", configHash: "abc", codeHash: "def" });

	const plan = (args: { v?: number; tool?: string; sig?: string; file?: string } = {}) => {
		const fake = fakeIndex();
		writeSection<Json>({
			index: fake.handle,
			file: "/repo/idx.jsonl",
			name: "tool",
			v: 1,
			tool,
			sig: "s1",
			entries: [{ path: file, facts: [{ name: "f" }] }],
		});

		return planSection<Json>({
			index: fake.handle,
			name: "tool",
			v: args.v ?? 1,
			tool: args.tool ?? tool,
			files: [args.file ?? file],
			sig: "sig" in args ? args.sig : "s1",
		});
	};

	it("keeps a record the index still sees as the same file", () => {
		const result = plan();
		expect([...result.cached.keys()]).toEqual([file]);
		expect(result.cached.get(file)).toEqual([{ name: "f" }]);
		expect(result.stale).toEqual([]);
	});

	it("drops a record whose file changed on disk", () => {
		const fake = fakeIndex();
		writeSection<Json>({
			index: fake.handle,
			file: "/repo/idx.jsonl",
			name: "tool",
			v: 1,
			tool,
			entries: [{ path: file, facts: [] }],
		});
		fake.setStatus(file, "changed");
		const result = planSection<Json>({ index: fake.handle, name: "tool", v: 1, tool, files: [file] });
		expect(result.stale).toEqual([file]);
		expect(result.cached.size).toBe(0);
	});

	it("drops a record written under another schema version, fingerprint or global input", () => {
		expect(plan({ v: 2 }).stale).toEqual([file]);
		expect(plan({ tool: toolFingerprint({ version: "1.0.1" }) }).stale).toEqual([file]);
		expect(plan({ sig: "s2" }).stale).toEqual([file]);
	});

	it("treats a section it never wrote as missing, and garbage as missing", () => {
		const fake = fakeIndex();
		fake.records.set(file, { other: { v: 1, tool, facts: [] } });
		expect(planSection<Json>({ index: fake.handle, name: "tool", v: 1, tool, files: [file] }).stale).toEqual([file]);

		fake.records.set(file, { tool: "not a section" });
		expect(planSection<Json>({ index: fake.handle, name: "tool", v: 1, tool, files: [file] }).stale).toEqual([file]);
	});
});

describe("writing", () => {
	const file = "/repo/a.ts";
	const tool = toolFingerprint({ version: "1.0.0" });

	it("reports what it cost and drops the files that are gone", () => {
		const fake = fakeIndex();
		// A tombstone that still carries this tool's section: the only kind a drop removes.
		fake.records.set("/repo/c.ts", { tool: { v: 1, tool, facts: [] }, other: { v: 1, deps: [] } });
		const result = writeSection<Json>({
			index: fake.handle,
			file: "/repo/idx.jsonl",
			name: "tool",
			v: 1,
			tool,
			entries: [
				{ path: file, facts: [{ name: "f" }] },
				{ path: "/repo/b.ts", facts: [] },
			],
			drop: ["/repo/c.ts"],
		});
		expect(result.written).toBe(2);
		expect(result.dropped).toBe(1);
		expect(result.warning).toBeNull();
		expect(result.bytes).toBeGreaterThan(0);
		expect(fake.records.get("/repo/c.ts")).toEqual({ other: { v: 1, deps: [] } });
	});

	it("turns a lock somebody else holds into a warning line, not an exception", () => {
		const fake = fakeIndex({
			flushError: new Error("file index: lock /repo/idx.jsonl.lock was not acquired in 5000ms"),
		});
		const result = writeSection<Json>({
			index: fake.handle,
			file: "/repo/idx.jsonl",
			name: "tool",
			v: 1,
			tool,
			entries: [{ path: file, facts: [] }],
		});
		expect(String(result.warning)).toMatch(/lock/);
		// A flush that threw has no compaction result at all: the two lines never describe
		// the same write.
		expect(result.compactionWarning).toBeNull();
	});

	it("reports a compaction the flush could not run, separately from a write that failed", () => {
		const fake = fakeIndex({ compactionWarning: "/repo/idx.jsonl compaction deferred: ENOSPC" });
		const result = writeSection<Json>({
			index: fake.handle,
			file: "/repo/idx.jsonl",
			name: "tool",
			v: 1,
			tool,
			entries: [{ path: file, facts: [] }],
		});
		// The records landed, so this is not a lost write: it is the one diagnostic that
		// explains why the index keeps growing, and only the caller can print it.
		expect(result.written).toBe(1);
		expect(result.warning).toBeNull();
		// The caller's template carries the path and the words "compaction deferred"
		// already, so the reason is handed over alone.
		expect(result.compactionWarning).toBe("ENOSPC");
		// A write that landed is not a compacted file.
		expect(result.compacted).toBe(false);
	});

	it("does not touch the index when there is nothing to write", () => {
		let flushed = 0;
		const fake = fakeIndex();
		const index: IndexHandle = {
			...fake.handle,
			flush: (): FlushResult => {
				flushed += 1;

				return quiet();
			},
		};
		writeSection<Json>({ index, file: "/repo/idx.jsonl", name: "tool", v: 1, tool, entries: [], drop: [] });
		expect(flushed).toBe(0);
	});

	it("drops its own section from a tombstone and leaves every other section alone", () => {
		const fake = fakeIndex();
		fake.records.set("/repo/gone.ts", { tool: { v: 1, tool, facts: [] }, other: { v: 1, deps: ["a.ts"] } });
		fake.gone.add("/repo/gone.ts");
		const result = writeSection<Json>({
			index: fake.handle,
			file: "/repo/idx.jsonl",
			name: "tool",
			v: 1,
			tool,
			entries: [],
			drop: fake.handle.tombstones(),
		});
		expect(result.dropped).toBe(1);
		expect(fake.records.get("/repo/gone.ts")).toEqual({ other: { v: 1, deps: ["a.ts"] } });
	});

	it("counts a drop only for a record that really carried the section", () => {
		const fake = fakeIndex();
		fake.gone.add("/repo/never-mine.ts");
		const result = writeSection<Json>({
			index: fake.handle,
			file: "/repo/idx.jsonl",
			name: "tool",
			v: 1,
			tool,
			entries: [],
			drop: fake.handle.tombstones(),
		});
		expect(result.dropped).toBe(0);
	});

	it("keeps the facts just written for a file that came back under a tombstone", () => {
		const fake = fakeIndex();
		fake.gone.add(file);
		const result = writeSection<Json>({
			index: fake.handle,
			file: "/repo/idx.jsonl",
			name: "tool",
			v: 1,
			tool,
			entries: [{ path: file, facts: [{ name: "f" }] }],
			drop: fake.handle.tombstones(),
		});
		expect(result.dropped).toBe(0);
		expect(fake.records.get(file)?.tool).toEqual({ v: 1, tool, facts: [{ name: "f" }], m: STAMP.mtimeMs, s: STAMP.size });
	});
});

describe("opening", () => {
	beforeEach(() => forgetIndexes());

	it("reads a record back through the real index and notices a changed file", () => {
		const { root, file } = stand();
		const source = write(root, "a.ts", "export const a = 1;\n");
		const tool = toolFingerprint({ version: "1.0.0", codeHash: "c" });
		const opened = openIndexSection({ root, option: file });
		expect(opened).not.toBeNull();
		if (opened === null) return;

		const cold = planSection<Json>({ index: opened.handle, name: "mine", v: 1, tool, files: [source] });
		expect(cold.stale).toEqual([source]);
		writeSection<Json>({
			index: opened.handle,
			file: opened.file,
			name: "mine",
			v: 1,
			tool,
			entries: [{ path: source, facts: [{ n: "f" }] }],
		});

		// Another run: a new handle parses the file it was left behind.
		forgetIndexes();
		const again = openIndexSection({ root, option: file });
		expect(again).not.toBeNull();
		if (again === null) return;
		const warm = planSection<Json>({ index: again.handle, name: "mine", v: 1, tool, files: [source] });
		expect(warm.stale).toEqual([]);
		expect(warm.cached.get(source)).toEqual([{ n: "f" }]);

		write(root, "a.ts", "export const a = 222;\n");
		expect(planSection<Json>({ index: again.handle, name: "mine", v: 1, tool, files: [source] }).stale).toEqual([
			source,
		]);
	});

	it("refuses an index whose header names another root, and leaves it alone", () => {
		const { root, file } = stand();
		const foreign = `{"v":1,"root":${JSON.stringify(path.join(root, "elsewhere"))}}\n`;
		fs.writeFileSync(file, foreign);

		expect(openIndexSection({ root, option: file })).toBeNull();
		expect(fs.readFileSync(file, "utf8")).toBe(foreign);
	});

	it("keeps the file usable when a section is named like the header issue", () => {
		const { root, file } = stand();
		const header = `{"v":1,"root":${JSON.stringify(root)}}\n`;
		// A section literally named "header root" whose value does not parse: the report
		// is `malformed section "header root"`, and that one damaged section must not be
		// mistaken for the foreign-root issue that condemns the whole file.
		fs.writeFileSync(file, `${header}{"p":"a.ts","m":1,"s":1,"h":"00","x":{"header root":tru}}\n`);
		const opened = openIndexSection({ root, option: file });
		expect(opened).not.toBeNull();
		if (opened === null) return;

		expect(opened.handle.section<Json>("header root").get("a.ts")).toBeUndefined();
		expect(opened.handle.issues).toEqual([`${file}:2 malformed section "header root"`]);

		// The damage is one section, not the foreign root: the index stays usable.
		expect(openIndexSection({ root, option: file })).not.toBeNull();
	});

	it("opens a file once per process, however the path is spelled", () => {
		const { root, file } = stand();
		const first = openIndexSection({ root, option: file });
		const second = openIndexSection({ root, option: `${path.dirname(file)}/./index.jsonl` });
		expect(first).not.toBeNull();
		expect(second?.handle).toBe(first?.handle);
		expect(second?.handle.root).toBe(root);
	});

	it("answers null when the path is not an index at all", () => {
		const { root, file } = stand();
		fs.mkdirSync(file);

		expect(openIndexSection({ root, option: file })).toBeNull();
		// The failure is remembered: a second attempt does not retry the same read.
		expect(openIndexSection({ root, option: file })).toBeNull();
	});

	it("stays on the cold path when the index is switched off", () => {
		const { root } = stand();
		expect(openIndexSection({ root, option: "off" })).toBeNull();
		expect(openIndexSection({ root, option: false })).toBeNull();
	});
});

describe("hashing the inputs a fingerprint is built from", () => {
	it("hashes the same JSON whatever the key order and ignores undefined values", () => {
		expect(hashJson({ a: 1, b: [2, 3] } as Json)).toBe(hashJson({ b: [2, 3], a: 1 } as Json));
		expect(hashJson({ a: 1 } as Json)).not.toBe(hashJson({ a: 2 } as Json));
	});

	it("changes the snapshot when a file's content changes, and ignores the index's own directory", () => {
		const dir = fs.mkdtempSync(path.join(os.tmpdir(), "utils-snapshot-"));
		scratch.push(dir);
		fs.writeFileSync(path.join(dir, "a.ts"), "one");
		fs.writeFileSync(path.join(dir, "b.ts"), "two");
		const before = hashSnapshot([dir]);
		expect(hashSnapshot([dir])).toBe(before);

		// The index lives in a dot directory: writing it must not change the
		// hash of the code it describes, or every run would invalidate itself.
		fs.mkdirSync(path.join(dir, ".turbo"));
		fs.writeFileSync(path.join(dir, ".turbo", "file-index.jsonl"), "x".repeat(64));
		expect(hashSnapshot([dir])).toBe(before);

		fs.writeFileSync(path.join(dir, "b.ts"), "two longer");
		expect(hashSnapshot([dir])).not.toBe(before);
	});

	it("does not change when a file is only touched: the hash is the content, not the stat", () => {
		const dir = fs.mkdtempSync(path.join(os.tmpdir(), "utils-snapshot-"));
		scratch.push(dir);
		const file = path.join(dir, "code.js");
		fs.writeFileSync(file, "export const a = 1;\n");
		const before = hashSnapshot([dir], [".js"]);

		// What a rebuild does: rewrite the same bytes with a new timestamp.
		const later = new Date(Date.now() + 60_000);
		fs.writeFileSync(file, "export const a = 1;\n");
		fs.utimesSync(file, later, later);
		expect(hashSnapshot([dir], [".js"])).toBe(before);

		fs.writeFileSync(file, "export const a = 2;\n");
		expect(hashSnapshot([dir], [".js"])).not.toBe(before);
	});

	it("filters by extension, so the artifacts a run writes cannot invalidate it", () => {
		const dir = fs.mkdtempSync(path.join(os.tmpdir(), "utils-snapshot-"));
		scratch.push(dir);
		fs.writeFileSync(path.join(dir, "code.js"), "code");
		fs.writeFileSync(path.join(dir, "report.json"), "{}");
		const before = hashSnapshot([dir], [".js"]);
		fs.writeFileSync(path.join(dir, "report.json"), '{"total":3}');
		expect(hashSnapshot([dir], [".js"])).toBe(before);
		expect(hashSnapshot([dir])).not.toBe(before);
	});
});

describe("pruning the records of files that are gone", () => {
	// The pruning decision is made from the DISK — is this file still there? — so the
	// tests hold real files and a real index, and only the file list of a run is faked.
	const both = (root: string, file: string, names: string[]): string => {
		const abs = write(root, "src/a.ts", "export const a = 1;\n");
		const index = openIndex({ root, file });
		for (const name of names)
			writeSection({ index, file, name, v: 1, tool: "t", entries: [{ path: abs, facts: { name } }] });

		return abs;
	};

	it("leaves the section of a file that exists but fell out of the run", () => {
		const { root, file } = stand();
		const inside = write(root, "src/a.ts", "export const a = 1;\n");
		const outside = write(root, "extra/b.ts", "export const b = 1;\n");
		const index = openIndex({ root, file });
		writeSection({
			index,
			file,
			name: "uu",
			v: 1,
			tool: "t",
			entries: [
				{ path: inside, facts: { a: 1 } },
				{ path: outside, facts: { b: 1 } },
			],
		});
		const before = index.stats();
		expect(pruneSection({ index, name: "uu", keep: [inside] })).toEqual({ marked: 0, dropped: 0 });
		expect(index.tombstones()).toEqual([]);
		// The value is dated now (the stamp of the bytes it describes), so the shape is
		// compared on what this test is about: the facts it kept.
		expect(index.section<Json>("uu").get(outside)).toMatchObject({ v: 1, tool: "t", facts: { b: 1 } });
		// A file this run did not scan is not dirtied either: nothing was written.
		expect(index.stats().dirty).toBe(0);
		expect(index.stats().fileBytes).toBe(before.fileBytes);
	});

	it("counts only a tombstone that carried the section", () => {
		const { root, file } = stand();
		const mine = write(root, "src/a.ts", "export const a = 1;\n");
		const other = write(root, "src/b.ts", "export const b = 1;\n");
		const index = openIndex({ root, file });
		writeSection({ index, file, name: "uu", v: 1, tool: "t", entries: [{ path: mine, facts: { a: 1 } }] });
		writeSection({
			index,
			file,
			name: "fa",
			v: 1,
			tool: "t",
			entries: [{ path: other, facts: { deps: ["src/a.ts"] } }],
		});
		fs.rmSync(other);

		expect(pruneSection({ index, name: "uu", keep: [mine] })).toEqual({ marked: 1, dropped: 0 });
		expect(index.tombstones()).toEqual(["src/b.ts"]);
		// The record is a tombstone now, and the section of the tool that still needs it
		// is untouched: a prune only knows about the name it was asked for.
		expect(index.section<Json>("fa").get(other)).toMatchObject({ v: 1, tool: "t", facts: { deps: ["src/a.ts"] } });
		// Second pass: the tombstone is already marked, so nothing is counted again.
		expect(pruneSection({ index, name: "uu", keep: [mine] })).toEqual({ marked: 0, dropped: 0 });
	});

	it("does nothing at all when the caller does not hold the file list", () => {
		const { root, file } = stand();
		const abs = both(root, file, ["uu"]);
		fs.rmSync(abs);
		const index = openIndex({ root, file });

		expect(pruneSection({ index, name: "uu" })).toEqual({ marked: 0, dropped: 0 });
		expect(index.tombstones()).toEqual([]);
		expect(index.stats().dirty).toBe(0);
		expect(index.section<Json>("uu").get(abs)).toBeDefined();
	});

	it("skips a path the disk cannot answer for instead of calling its record gone", () => {
		const { root, file } = stand();
		const blockedDir = path.join(root, "blocked");
		const blocked = write(root, "blocked/a.ts", "export const a = 1;\n");
		// A symlink that points at itself: `stat` answers ELOOP, forever.
		const loop = path.join(root, "loop.ts");
		fs.symlinkSync(loop, loop);
		const index = openIndex({ root, file });
		writeSection({
			index,
			file,
			name: "uu",
			v: 1,
			tool: "t",
			entries: [
				{ path: blocked, facts: { a: 1 } },
				{ path: loop, facts: { b: 1 } },
			],
		});
		// No traverse right on the directory: the disk cannot say whether the file is
		// there (EACCES for a normal user, EPERM for root, which skips this branch).
		fs.chmodSync(blockedDir, 0o000);
		try {
			expect(pruneSection({ index, name: "uu", keep: [] })).toEqual({ marked: 0, dropped: 0 });
		} finally {
			fs.chmodSync(blockedDir, 0o755);
		}
		// "I cannot look" is not "it is gone": neither record was touched.
		expect(index.tombstones()).toEqual([]);
		expect(index.section<Json>("uu").get(blocked)).toBeDefined();
		expect(index.section<Json>("uu").get(loop)).toBeDefined();
	});

	it("lets two owners drop their own copy in turn and leaves nothing behind", () => {
		const { root, file } = stand();
		const abs = both(root, file, ["uu", "fa"]);
		fs.rmSync(abs);
		const index = openIndex({ root, file });

		expect(pruneSection({ index, name: "uu", keep: [] })).toEqual({ marked: 1, dropped: 1 });
		expect(index.section<Json>("uu").get(abs)).toBeUndefined();
		expect(index.section<Json>("fa").get(abs)).toBeDefined();
		expect(pruneSection({ index, name: "fa", keep: [] })).toEqual({ marked: 0, dropped: 1 });
		// The tombstone holds no section any more, so the rewrite finally drops it.
		index.flush();
		index.compact();
		const reopened = openIndex({ root, file });
		expect(reopened.paths()).toEqual([]);
		expect(reopened.stats().records).toBe(0);
		expect(reopened.stats().tombstones).toBe(0);
	});
});
