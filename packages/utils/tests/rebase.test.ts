import childProcess from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { openIndex } from "../node/file-index";

// One file, several handles. Every test here pins a write-path rule: a handle
// whose cached offsets were invalidated by ANOTHER writer must re-read the file
// and merge instead of rewriting "its own" version of it, and the lock must not
// be broken while a live writer holds it.

const stands: string[] = [];

const stand = (): { root: string; file: string } => {
	const base = fs.mkdtempSync(path.join(os.tmpdir(), "utils-rebase-"));
	stands.push(base);
	const root = path.join(base, "root");
	fs.mkdirSync(root, { recursive: true });

	return { root, file: path.join(base, "index.jsonl") };
};

afterEach(() => {
	for (const dir of stands.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

const write = (root: string, rel: string, content: string): string => {
	const abs = path.join(root, rel);
	fs.mkdirSync(path.dirname(abs), { recursive: true });
	fs.writeFileSync(abs, content);

	return abs;
};

// Physical lines that carry a record (space-only padding is not a record).
const liveLines = (file: string): string[] =>
	fs
		.readFileSync(file, "utf8")
		.split("\n")
		.filter((line) => line.trim() !== "");

describe("a file replaced between set() and flush()", () => {
	it("keeps the value this handle just wrote", () => {
		const { root, file } = stand();
		write(root, "a.ts", "a\n");
		const first = openIndex({ root, file });
		first.scan();
		first.section<string>("owner").set("a.ts", "old");
		first.flush();

		const second = openIndex({ root, file });
		first.section<string>("owner").set("a.ts", "new");
		// A foreign compact() renames a fresh inode into place: every offset the first
		// handle holds now points into a file that no longer exists. The re-read line
		// says "old", and its unparsed spans must not be allowed to overwrite "new"
		// when the line is decoded at flush() time.
		second.compact();
		first.flush();

		const reopened = openIndex({ root, file });
		expect(reopened.section<string>("owner").get("a.ts")).toBe("new");
		expect(reopened.issues).toEqual([]);
		expect(liveLines(file)).toHaveLength(2);
	});
});

describe("compact() while another writer added records", () => {
	it("drops nothing the other writer appended", () => {
		const { root, file } = stand();
		write(root, "a.ts", "a\n");
		write(root, "b.ts", "b\n");
		const first = openIndex({ root, file });
		first.scan();
		first.section<string>("owner").set("a.ts", "one");
		first.flush();

		const second = openIndex({ root, file });
		second.section<string>("owner").set("b.ts", "two");
		second.flush();

		// The first handle never saw b.ts: a rewrite of its in-memory view alone would
		// delete the record as if it had never existed.
		first.compact();

		const reopened = openIndex({ root, file });
		expect(reopened.stats().records).toBe(2);
		expect(reopened.section<string>("owner").get("a.ts")).toBe("one");
		expect(reopened.section<string>("owner").get("b.ts")).toBe("two");
		expect(reopened.issues).toEqual([]);
	});
});

describe("two handles on an empty index", () => {
	it("keeps both sides' records when they flush in turn", () => {
		const { root, file } = stand();
		write(root, "a.ts", "a\n");
		write(root, "b.ts", "b\n");
		// Both handles load an ABSENT file, so both have no header to append to and a
		// rewrite is their only way out. The second one must notice that the file
		// appeared and merge into it instead of writing its own header over it.
		const first = openIndex({ root, file });
		first.scan();
		first.section<string>("owner").set("a.ts", "x");
		const second = openIndex({ root, file });
		second.scan();
		second.section<string>("owner").set("b.ts", "y");

		first.flush();
		second.flush();

		const reopened = openIndex({ root, file });
		expect(reopened.stats().records).toBe(2);
		expect(reopened.section<string>("owner").get("a.ts")).toBe("x");
		expect(reopened.section<string>("owner").get("b.ts")).toBe("y");
		expect(reopened.issues).toEqual([]);
		expect(liveLines(file)).toHaveLength(3);
	});
});

describe("two writers on the same inode", () => {
	it("keeps this handle's version, keeps the foreign record, writes no duplicate", () => {
		const { root, file } = stand();
		write(root, "a.ts", "a\n");
		write(root, "b.ts", "b\n");
		const first = openIndex({ root, file });
		first.scan();
		first.section<string>("owner").set("a.ts", "v1");
		first.flush();

		// The second writer appends to the SAME file: the inode is unchanged, so only
		// the size can reveal that this handle's offsets moved under it.
		const second = openIndex({ root, file });
		second.section<string>("owner").set("b.ts", "foreign");
		second.flush();

		first.section<string>("owner").set("a.ts", "v2");
		first.flush();

		const reopened = openIndex({ root, file });
		expect(reopened.section<string>("owner").get("a.ts")).toBe("v2");
		expect(reopened.section<string>("owner").get("b.ts")).toBe("foreign");
		// A blind append would leave v1's line live next to v2's, which load() reports
		// as a duplicate — the crash trace that must not appear on a normal run.
		expect(reopened.issues).toEqual([]);
		expect(liveLines(file)).toHaveLength(3);
	});
});

describe("a file that comes back", () => {
	it("keeps no sections when the content changed", () => {
		const { root, file } = stand();
		write(root, "a.ts", "one\n");
		const index = openIndex({ root, file });
		index.scan();
		index.section<string>("owner").set("a.ts", "about one");
		index.flush();

		fs.rmSync(path.join(root, "a.ts"));
		expect(index.scan().removed).toEqual(["a.ts"]);
		index.flush();

		// Same path, different bytes: the tombstoned sections described a file that is
		// gone, and keeping them would report facts about bytes nobody has seen.
		write(root, "a.ts", "two but longer\n");
		expect(index.scan().added).toEqual(["a.ts"]);
		expect(index.record("a.ts")?.sections).toEqual({});
		index.flush();

		const reopened = openIndex({ root, file });
		expect(reopened.section("owner").get("a.ts")).toBeUndefined();
		expect(reopened.record("a.ts")?.sections).toEqual({});
	});

	it("keeps the sections when the content is identical", () => {
		const { root, file } = stand();
		write(root, "a.ts", "one\n");
		const index = openIndex({ root, file });
		index.scan();
		index.section<string>("owner").set("a.ts", "about one");
		index.flush();

		fs.rmSync(path.join(root, "a.ts"));
		index.scan();
		write(root, "a.ts", "one\n");
		expect(index.scan().added).toEqual(["a.ts"]);

		// Nothing about the bytes moved, so the facts still describe the file.
		expect(index.record("a.ts")?.sections).toEqual({ owner: "about one" });
	});
});

describe("issues after a rebase", () => {
	it("reports the re-read file's damage in file order, exactly once", () => {
		const { root, file } = stand();
		write(root, "a.ts", "a\n");
		const index = openIndex({ root, file });
		index.scan();
		index.section<string>("owner").set("a.ts", "v1");
		index.flush();
		expect(index.issues).toEqual([]);

		// A foreign writer died mid-line: the torn line sits on disk, the record above
		// it is fine. The rebase has to rebuild `issues` from the file it re-read, not
		// keep a stale list and not report the same damage twice.
		fs.appendFileSync(file, '{"p":"ghost.ts",\n');
		index.section<string>("owner").set("a.ts", "v2");
		index.flush();

		expect(index.issues).toEqual([`${file}:3 malformed line`]);
		const reopened = openIndex({ root, file });
		expect(reopened.section<string>("owner").get("a.ts")).toBe("v2");
	});
});

describe("the lock file", () => {
	it("is not taken while a live process holds it, however old it looks", () => {
		const { root, file } = stand();
		write(root, "a.ts", "a\n");
		const index = openIndex({ root, file });
		index.scan();
		index.section<string>("owner").set("a.ts", "v");
		fs.writeFileSync(`${file}.lock`, `${process.pid}\n`);
		const old = new Date(Date.now() - 60_000);
		fs.utimesSync(`${file}.lock`, old, old);

		// A live holder is legitimately slow (a big scan pauses for seconds): breaking
		// its lock would let two writers interleave. The wait ends in a throw instead.
		expect(() => index.flush()).toThrow(/held by another writer/);
		expect(fs.existsSync(`${file}.lock`)).toBe(true);
		// The wait itself is LOCK_TIMEOUT_MS (5 s), longer than the default test timeout.
	}, 15_000);

	it("is taken when the process that wrote it is gone", () => {
		const { root, file } = stand();
		write(root, "a.ts", "a\n");
		const index = openIndex({ root, file });
		index.scan();
		index.section<string>("owner").set("a.ts", "v");
		const dead = childProcess.spawnSync(process.execPath, ["-e", ""]);
		expect(dead.pid).toBeGreaterThan(0);
		fs.writeFileSync(`${file}.lock`, `${String(dead.pid)}\n`);

		index.flush();

		expect(fs.existsSync(`${file}.lock`)).toBe(false);
		expect(openIndex({ root, file }).section<string>("owner").get("a.ts")).toBe("v");
	});

	it("falls back to the age rule when it holds no pid", () => {
		const { root, file } = stand();
		write(root, "a.ts", "a\n");
		const index = openIndex({ root, file });
		index.scan();
		index.section<string>("owner").set("a.ts", "v");
		fs.writeFileSync(`${file}.lock`, "");
		const old = new Date(Date.now() - 60_000);
		fs.utimesSync(`${file}.lock`, old, old);

		index.flush();

		expect(fs.existsSync(`${file}.lock`)).toBe(false);
		expect(openIndex({ root, file }).section<string>("owner").get("a.ts")).toBe("v");
	});
});

describe("a record written by someone else", () => {
	it("reports an unknown member instead of dropping it silently", () => {
		const { root, file } = stand();
		write(root, "a.ts", "a\n");
		const header = `{"v":1,"root":${JSON.stringify(root)}}\n`;
		// `"x"` is not the last member, so the lazy path cannot be used and the whole
		// line is parsed: the member the parser does not know must be reported, or a
		// tombstone flag could disappear on the next rewrite without a trace.
		fs.writeFileSync(file, `${header}{"p":"a.ts","m":1,"s":1,"h":"00","x":{},"z":true}\n`);

		const index = openIndex({ root, file });

		expect(index.issues).toEqual([`${file}:2 unknown member "z"`]);
		expect(index.record("a.ts")).toBeDefined();
	});
});

describe("a section read through the handle that compacted", () => {
	it("reads the file compact() renamed into place, not the replaced inode", () => {
		const { root, file } = stand();
		write(root, "a.ts", "a\n");
		write(root, "b.ts", "b\n");
		const seed = openIndex({ root, file });
		seed.scan();
		seed.section<string>("owner").set("a.ts", "A".repeat(200));
		seed.section<string>("owner").set("b.ts", "B");
		seed.flush();

		// A longer value for a.ts is appended and the old line blanked, so the file
		// this compact() writes is SHORTER than the one the reader loaded.
		const other = openIndex({ root, file });
		other.section<string>("owner").set("a.ts", "A".repeat(400));
		other.flush();

		// A fresh handle has not decoded "B" yet: its value is still a span into the
		// line, read through one cached descriptor. compact() renames a new inode into
		// place under that descriptor, and reading the NEW offsets from the OLD file
		// would answer another record's bytes (or report a false malformed section).
		const reader = openIndex({ root, file });
		reader.compact();

		expect(reader.section<string>("owner").get("b.ts")).toBe("B");
		expect(reader.issues).toEqual([]);
	});
});

describe("a section deleted before a rebase", () => {
	it("stays deleted when another writer appended meanwhile", () => {
		const { root, file } = stand();
		write(root, "x.ts", "x\n");
		write(root, "y.ts", "y\n");
		write(root, "z.ts", "z\n");
		const first = openIndex({ root, file });
		first.scan();
		first.section<number>("mine").set("x.ts", 1);
		first.section<number>("mine").set("y.ts", 2);
		first.flush();

		// A foreign append moves the size, so the next flush() of the first handle
		// re-reads the file — and the re-read line of y.ts still carries "mine".
		const second = openIndex({ root, file });
		second.section<number>("mine").set("z.ts", 3);
		second.flush();

		first.section<number>("mine").delete("y.ts");
		first.flush();

		const reopened = openIndex({ root, file });
		expect(reopened.section("mine").get("y.ts")).toBeUndefined();
		expect(reopened.section("mine").get("z.ts")).toBe(3);
		expect(reopened.issues).toEqual([]);
	});
});

describe("an unusable header repaired by another writer", () => {
	it("merges the records that writer added instead of rewriting over them", () => {
		const { root, file } = stand();
		write(root, "a.ts", "a\n");
		write(root, "b.ts", "b\n");
		// A dead writer left garbage where the header belongs: both handles load an
		// unreadable line 1, so a rewrite is the only way either of them can flush.
		fs.writeFileSync(file, "not a header\n");
		const first = openIndex({ root, file });
		first.scan();
		first.section<string>("owner").set("a.ts", "x");
		const second = openIndex({ root, file });
		second.scan();
		second.section<string>("owner").set("b.ts", "y");

		first.flush();
		// The second handle still believes line 1 is unusable, but the file on disk is
		// fine now: rewriting its own view would drop the record `first` just wrote.
		second.flush();

		const reopened = openIndex({ root, file });
		expect(reopened.stats().records).toBe(2);
		expect(reopened.section<string>("owner").get("a.ts")).toBe("x");
		expect(reopened.section<string>("owner").get("b.ts")).toBe("y");
		expect(reopened.issues).toEqual([]);
	});
});
