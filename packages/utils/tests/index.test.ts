import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

import { openIndex } from "../node/file-index";
import type { FileIndex } from "../node/file-index";

// Every test owns a throwaway directory: `root/` is the tree being indexed and
// `index.jsonl` sits NEXT to it, so the index is never part of its own walk.
const stands: string[] = [];

const stand = (): { root: string; file: string } => {
	const base = fs.mkdtempSync(path.join(os.tmpdir(), "utils-index-"));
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

const sha256 = (content: string): string => crypto.createHash("sha256").update(content).digest("hex");

// Physical lines that carry a record (space-only padding is not a record).
const liveLines = (file: string): string[] =>
	fs
		.readFileSync(file, "utf8")
		.split("\n")
		.filter((line) => line.trim() !== "");

describe("scan — the common record", () => {
	it("lists everything as added on the first run and nothing on the second", () => {
		const { root, file } = stand();
		write(root, "a.ts", "export const a = 1;\n");
		write(root, "nested/b.tsx", "export const b = 2;\n");
		write(root, "nested/skip.md", "not scanned\n");

		const index = openIndex({ root, file });
		const first = index.scan();
		expect(first.added.sort()).toEqual(["a.ts", "nested/b.tsx"]);
		expect(first.changed).toEqual([]);
		expect(first.removed).toEqual([]);
		index.flush();

		expect(index.scan()).toEqual({ added: [], changed: [], removed: [] });
		expect(index.stats().records).toBe(2);
		expect(index.record("a.ts")?.hash).toBe(sha256("export const a = 1;\n"));
	});

	it("reports an edit as changed and a deletion as removed, tombstone keeping its section data", () => {
		const { root, file } = stand();
		const abs = write(root, "a.ts", "one\n");
		const index = openIndex({ root, file });
		expect(index.scan().added).toEqual(["a.ts"]);
		index.section<string>("owner").set("a.ts", "fact");
		index.flush();

		write(root, "a.ts", "two, a good deal longer\n");
		const reopened = openIndex({ root, file });
		expect(reopened.scan()).toEqual({ added: [], changed: ["a.ts"], removed: [] });

		fs.rmSync(abs);
		expect(reopened.scan()).toEqual({ added: [], changed: [], removed: ["a.ts"] });
		reopened.flush();

		const third = openIndex({ root, file });
		const tombstone = third.record("a.ts");
		expect(tombstone?.deleted).toBe(true);
		expect(tombstone?.sections).toEqual({ owner: "fact" });
		expect(third.section<string>("owner").get("a.ts")).toBe("fact");
		// The tombstone is not reported twice: the file was already gone.
		expect(third.scan()).toEqual({ added: [], changed: [], removed: [] });
	});

	it("treats a rename as add + remove and keeps the old path's sections", () => {
		const { root, file } = stand();
		const from = write(root, "a.ts", "same bytes\n");
		const index = openIndex({ root, file });
		index.scan();
		index.section<string>("owner").set("a.ts", "kept");
		index.flush();

		fs.renameSync(from, path.join(root, "b.ts"));
		expect(index.scan()).toEqual({ added: ["b.ts"], changed: [], removed: ["a.ts"] });
		index.flush();

		const reopened = openIndex({ root, file });
		expect(reopened.record("b.ts")?.deleted).toBe(false);
		expect(reopened.record("a.ts")).toMatchObject({ deleted: true, sections: { owner: "kept" } });
	});

	it("cannot see an edit that preserves mtimeMs and size, and does see it when the stat moved", () => {
		const { root, file } = stand();
		const abs = write(root, "a.ts", "aaaa");
		// A round second so utimesSync restores exactly what statSync reported.
		const fixed = 1_700_000_000;
		fs.utimesSync(abs, fixed, fixed);

		const index = openIndex({ root, file });
		index.scan();
		index.flush();
		expect(index.record("a.ts")?.mtimeMs).toBe(fixed * 1000);

		// Same size, same mtime, different content: the documented blind spot.
		fs.writeFileSync(abs, "bbbb");
		fs.utimesSync(abs, fixed, fixed);
		expect(index.status("a.ts")).toBe("unchanged");
		expect(index.record("a.ts")?.hash).toBe(sha256("aaaa"));

		// The stat differs now, so the hash path is entered and sees the edit.
		fs.writeFileSync(abs, "cccc");
		fs.utimesSync(abs, fixed + 5, fixed + 5);
		expect(index.status("a.ts")).toBe("changed");
		expect(index.record("a.ts")?.hash).toBe(sha256("cccc"));
		expect(index.record("a.ts")?.size).toBe(4);
	});

	it("status answers for a single path that walk() never visits", () => {
		const { root, file } = stand();
		write(root, "notes.md", "outside the default extensions\n");
		const index = openIndex({ root, file });

		expect(index.status("notes.md")).toBe("added");
		expect(index.status("notes.md")).toBe("unchanged");
		expect(index.status("missing.md")).toBe("unknown");
		expect(index.scan()).toEqual({ added: [], changed: [], removed: ["notes.md"] });
	});
});

describe("load — streaming and forgiving", () => {
	it("reports a malformed line in issues and keeps every other record", () => {
		const { root, file } = stand();
		write(root, "a.ts", "x\n");
		const index = openIndex({ root, file });
		index.scan();
		index.section<string>("owner").set("a.ts", "kept");
		index.flush();

		fs.appendFileSync(file, "{ this is not json\n");
		fs.appendFileSync(file, '{"p":"b.ts","m":1,"s":1,"h":"deadbeef"}\n');

		const reopened = openIndex({ root, file });
		expect(reopened.issues).toHaveLength(1);
		expect(reopened.issues[0]).toContain(`${file}:3`);
		expect(reopened.record("a.ts")?.sections).toEqual({ owner: "kept" });
		expect(reopened.record("b.ts")?.hash).toBe("deadbeef");
	});

	it("starts a fresh file when the header is unusable", () => {
		const { root, file } = stand();
		write(root, "a.ts", "x\n");
		fs.writeFileSync(file, "not a header\n");
		const index = openIndex({ root, file });
		expect(index.issues[0]).toContain(`${file}:1 malformed header`);

		index.scan();
		index.flush();
		const reopened = openIndex({ root, file });
		expect(reopened.issues).toEqual([]);
		expect(reopened.record("a.ts")?.deleted).toBe(false);
	});
});

describe("flush — in place, never O(file)", () => {
	it("rewrites shorter and equal records in place and appends a longer one", () => {
		const { root, file } = stand();
		write(root, "a.ts", "x\n");
		const index = openIndex({ root, file });
		index.scan();
		index.section<string>("owner").set("a.ts", "aaaa");
		index.flush();
		const settled = fs.statSync(file).size;
		expect(liveLines(file)).toHaveLength(2);

		// Equal length: same bytes, no growth, no append.
		index.section<string>("owner").set("a.ts", "bbbb");
		index.flush();
		expect(fs.statSync(file).size).toBe(settled);

		// Shorter: padded with spaces, still one physical line, no growth.
		index.section<string>("owner").set("a.ts", "c");
		index.flush();
		expect(fs.statSync(file).size).toBe(settled);
		expect(liveLines(file)).toHaveLength(2);
		expect(openIndex({ root, file }).section<string>("owner").get("a.ts")).toBe("c");

		// Longer: appended, old line blanked to spaces, the live line count holds.
		const longer = "d".repeat(500);
		index.section<string>("owner").set("a.ts", longer);
		index.flush();
		expect(fs.statSync(file).size).toBeGreaterThan(settled);
		expect(liveLines(file)).toHaveLength(2);
		expect(openIndex({ root, file }).section<string>("owner").get("a.ts")).toBe(longer);

		index.compact();
		expect(liveLines(file)).toHaveLength(2);
		expect(openIndex({ root, file }).issues).toEqual([]);
	});

	it("leaves the bytes of untouched lines identical", () => {
		const { root, file } = stand();
		write(root, "a.ts", "a\n");
		write(root, "b.ts", "b\n");
		write(root, "c.ts", "c\n");
		const index = openIndex({ root, file });
		index.scan();
		for (const rel of ["a.ts", "b.ts", "c.ts"]) index.section<string>("owner").set(rel, "v1");
		index.flush();

		const before = liveLines(file);
		index.section<string>("owner").set("b.ts", "v2 but longer than the first value");
		index.flush();
		const after = liveLines(file);

		expect(after[0]).toBe(before[0]); // the header
		for (const line of before.slice(1)) {
			const record: { p: string } = JSON.parse(line);
			if (record.p === "b.ts") continue;
			expect(after).toContain(line);
		}
	});

	it("writes nothing when no record is dirty", () => {
		const { root, file } = stand();
		write(root, "a.ts", "a\n");
		const index = openIndex({ root, file });
		index.scan();
		index.flush();
		const bytes = fs.readFileSync(file);

		index.flush();
		index.flush();
		expect(fs.readFileSync(file).equals(bytes)).toBe(true);
	});
});

describe("sections — owners do not clobber each other", () => {
	it("keeps every named section independent on one file", () => {
		const { root, file } = stand();
		write(root, "a.ts", "x\n");
		const index = openIndex({ root, file });
		index.scan();
		const alpha = index.section<{ n: number }>("alpha");
		const beta = index.section<string[]>("beta");

		alpha.set("a.ts", { n: 1 });
		beta.set("a.ts", ["b"]);
		index.flush();
		alpha.set("a.ts", { n: 2 });
		expect(beta.get("a.ts")).toEqual(["b"]);
		index.flush();

		const reopened: FileIndex = openIndex({ root, file });
		expect(reopened.section<{ n: number }>("alpha").get("a.ts")).toEqual({ n: 2 });
		expect(reopened.section<string[]>("beta").get("a.ts")).toEqual(["b"]);
		expect(reopened.stats().sections).toEqual(["alpha", "beta"]);

		reopened.section("alpha").delete("a.ts");
		expect(reopened.section<string[]>("beta").get("a.ts")).toEqual(["b"]);
		expect(reopened.section("alpha").get("a.ts")).toBeUndefined();
		reopened.flush();
		expect(openIndex({ root, file }).record("a.ts")?.sections).toEqual({ beta: ["b"] });
	});

	it("creates a stat-less record for a path no scan has seen yet", () => {
		const { root, file } = stand();
		write(root, "a.ts", "x\n");
		const index = openIndex({ root, file });
		index.section<string>("owner").set("a.ts", "early");
		index.flush();

		const reopened = openIndex({ root, file });
		expect(reopened.section<string>("owner").get("a.ts")).toBe("early");
		expect(reopened.record("a.ts")).toMatchObject({ mtimeMs: 0, size: 0, hash: "", deleted: false });
		expect(reopened.scan().added).toEqual(["a.ts"]);
		expect(reopened.record("a.ts")?.hash).toBe(sha256("x\n"));
		expect(reopened.section<string>("owner").get("a.ts")).toBe("early");
	});
});

describe("compact — the only full rewrite", () => {
	it("drops only a tombstone that carries no section data", () => {
		const { root, file } = stand();
		write(root, "a.ts", "a\n");
		const gone = write(root, "b.ts", "b\n");
		write(root, "plain.ts", "p\n");
		const index = openIndex({ root, file });
		index.scan();
		for (const rel of ["a.ts", "b.ts"]) index.section<string>("owner").set(rel, "keep");
		index.flush();

		fs.rmSync(gone);
		expect(index.scan().removed).toEqual(["b.ts"]);
		index.flush();
		const beforeSize = fs.statSync(file).size;

		index.compact();
		const after = liveLines(file);
		// header + a.ts + plain.ts (live, no section data) + b.ts (tombstone WITH data)
		expect(after).toHaveLength(4);
		expect(fs.statSync(file).size).toBeLessThan(beforeSize);

		const reopened = openIndex({ root, file });
		expect(reopened.issues).toEqual([]);
		// A live record is never dropped, section data or not…
		expect(reopened.record("plain.ts")).toMatchObject({ deleted: false, sections: {} });
		// …and a tombstone survives as long as the product that owns its facts may
		// still need to read them.
		expect(reopened.record("b.ts")).toMatchObject({ deleted: true, sections: { owner: "keep" } });
		expect(reopened.record("a.ts")).toMatchObject({ deleted: false, sections: { owner: "keep" } });
		expect(reopened.stats().records).toBe(2);
	});

	it("reports a foreign header root and refuses to open it without adoptRoot", () => {
		const first = stand();
		const second = stand();
		write(first.root, "a.ts", "a\n");
		const one = openIndex({ root: first.root, file: first.file });
		one.scan();
		one.section<string>("one").set("a.ts", "x");
		one.flush();

		// A different root over the same file is a caller error: opening it throws,
		// so it can never tombstone — and compact away — the other root's records.
		expect(() => openIndex({ root: second.root, file: first.file })).toThrow(/differs from the opened root/);
		expect(openIndex({ root: first.root, file: first.file }).record("a.ts")?.sections).toEqual({ one: "x" });

		// `adoptRoot` is the explicit "I know: the records now belong to my root".
		const adopted = openIndex({ root: second.root, file: first.file, adoptRoot: true });
		expect(adopted.issues[0]).toContain("differs from the opened root");
		expect(adopted.record("a.ts")?.sections).toEqual({ one: "x" });
		expect(adopted.stats().records).toBe(1);
	});
});

describe("a second writer on the same file", () => {
	it("keeps the record when flush fails between the appended line and the blank", () => {
		const { root, file } = stand();
		write(root, "a.ts", "a\n");
		const index = openIndex({ root, file });
		index.scan();
		index.section<string>("owner").set("a.ts", "short");
		index.flush();

		const long = "v".repeat(400);
		index.section<string>("owner").set("a.ts", long);

		// A crash in the middle of flush(): the FIRST write of the pair (the new
		// line) lands, the SECOND one (blanking the old line) does not.
		const original = fs.writeSync;
		const spy = vi.spyOn(fs, "writeSync").mockImplementation((...args: Parameters<typeof original>) => {
			const [, written] = args;
			// Every write travels as a Buffer (writeAll), so the padding is sniffed there.
			const text = typeof written === "string" ? written : Buffer.isBuffer(written) ? written.toString("utf8") : "";
			if (text.trim() === "" && text.includes(" ")) throw new Error("simulated crash");

			return original(...args);
		});
		try {
			expect(() => index.flush()).toThrow(/simulated crash/);
		} finally {
			spy.mockRestore();
		}

		// The new line sits on disk next to the old one, and load() is last-wins, so
		// the record survived. Blanking first would have lost it without a signal.
		expect(liveLines(file)).toHaveLength(3);
		expect(fs.existsSync(`${file}.lock`)).toBe(false);
		const reopened = openIndex({ root, file });
		expect(reopened.section<string>("owner").get("a.ts")).toBe(long);
		// The duplicate is reported on load, which is the only trace of the crash.
		expect(reopened.issues).toHaveLength(1);
		expect(reopened.issues[0]).toContain("duplicate record");
	});

	it("does not corrupt the file after another handle compacted it", () => {
		const { root, file } = stand();
		write(root, "a.ts", "a\n");
		write(root, "b.ts", "b\n");
		const outer = openIndex({ root, file });
		outer.scan();
		outer.section<string>("owner").set("a.ts", "v1");
		outer.flush();

		// Both handles hold the same offsets; then one of them compacts, which renames
		// a fresh file into place and moves every offset.
		const second = openIndex({ root, file });
		expect(second.record("a.ts")?.sections).toEqual({ owner: "v1" });
		outer.compact();

		second.section<string>("owner").set("b.ts", "from the second handle");
		second.flush();

		const reopened = openIndex({ root, file });
		expect(reopened.issues).toEqual([]);
		expect(reopened.section<string>("owner").get("a.ts")).toBe("v1");
		expect(reopened.section<string>("owner").get("b.ts")).toBe("from the second handle");
	});

	it("does not glue a record to a line that lost its LF", () => {
		const { root, file } = stand();
		write(root, "a.ts", "a\n");
		// A previous crash left a record without its terminating LF.
		fs.writeFileSync(file, `${JSON.stringify({ v: 1, root })}\n{"p":"ghost.ts","m":1,"s":1,"h":"dead",`);

		const index = openIndex({ root, file });
		index.scan();
		index.flush();

		const reopened = openIndex({ root, file });
		expect(reopened.record("a.ts")?.hash).toBe(sha256("a\n"));
		// Only the truncated line is malformed: the record after it is intact.
		expect(reopened.issues).toHaveLength(1);
		expect(reopened.issues[0]).toContain("malformed line");
	});
});

describe("an index path that cannot be read", () => {
	it("throws from openIndex() while every damaged LINE is only reported", () => {
		const { root, file } = stand();
		// A directory is not an index: opening it succeeds on POSIX, the first read
		// does not. This is the documented third throw — the caller's mistake, unlike a
		// malformed record, which lands in `issues` and never throws.
		fs.mkdirSync(file);

		expect(() => openIndex({ root, file })).toThrow(/EISDIR/);
	});
});
