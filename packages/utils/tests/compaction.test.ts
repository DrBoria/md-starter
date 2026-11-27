import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

import { openIndex } from "../node/file-index";

// A record is rewritten in place while it still fits, and appended while it grows.
// The appended version leaves the old line behind as padding: the file grows by
// everything a record used to be, so a scanner that rewrites the same records on
// every run grows the index without bound. These tests pin the two answers to that:
// the counters stats() reports (liveBytes/blankBytes) and the automatic compaction
// flush() runs when the padding passes the threshold in the header.
//
// The threshold is absolute (16 MB) as well as relative, so the test that actually
// crosses it pays ~16 MB of writing: it is one test, not one per assertion.

const stands: string[] = [];

const stand = (): { root: string; file: string } => {
	const base = fs.mkdtempSync(path.join(os.tmpdir(), "utils-compaction-"));
	stands.push(base);
	const root = path.join(base, "root");
	fs.mkdirSync(root, { recursive: true });

	return { root, file: path.join(base, "index.jsonl") };
};

afterEach(() => {
	vi.restoreAllMocks();
	for (const dir of stands.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

// One line per FAILED attempt: a retry that was skipped because nothing changed says
// nothing new, and a caller that prints every line must not see the same reason twice.
const deferred = (line: string): boolean => /compaction deferred/.test(line);

const write = (root: string, rel: string, content: string): string => {
	const abs = path.join(root, rel);
	fs.mkdirSync(path.dirname(abs), { recursive: true });
	fs.writeFileSync(abs, content);

	return abs;
};

const sizeOf = (file: string): number => fs.statSync(file).size;

// Growing rewrites of one record: every flush leaves the previous line behind.
const grow = (index: ReturnType<typeof openIndex>, rel: string, bytes: number, times: number): number => {
	let compacted = 0;
	for (let step = 0; step < times; step += 1) {
		index.section<string>("tool").set(rel, "x".repeat(bytes + step));
		if (index.flush().compacted) compacted += 1;
	}

	return compacted;
};

describe("what a compacted file would keep", () => {
	it("counts the padding a rewrite leaves and the bytes a compacted file would keep", () => {
		const { root, file } = stand();
		write(root, "a.ts", "a\n");
		const index = openIndex({ root, file });
		index.section<string>("tool").set("a.ts", "y".repeat(200));
		index.flush();

		const first = index.stats();
		expect(first.blankBytes).toBe(0);
		expect(first.records).toBe(1);
		expect(first.dirty).toBe(0);
		// One record line plus the header, and nothing else.
		expect(first.liveBytes).toBe(sizeOf(file));

		// Shorter content fits in the old line: it is rewritten in place and the rest of
		// the line becomes padding. The file does not grow, but its live part shrinks.
		index.section<string>("tool").set("a.ts", "z".repeat(100));
		index.flush();

		const second = index.stats();
		expect(second.fileBytes).toBe(first.fileBytes);
		expect(second.blankBytes).toBeGreaterThan(50);
		expect(second.liveBytes).toBe(second.fileBytes - second.blankBytes);
		expect(index.flush().compacted).toBe(false);
	});

	it("stays under the threshold while the padding is small, and says so", () => {
		const { root, file } = stand();
		write(root, "a.ts", "a\n");
		const index = openIndex({ root, file });
		const compacted = grow(index, "a.ts", 100, 5);
		const stats = index.stats();
		expect(compacted).toBe(0);
		expect(stats.blankBytes).toBeGreaterThan(0);
		expect(stats.compactionPending).toBe(false);
		// The file carries the live record plus the old lines it blanked, and no more.
		expect(stats.fileBytes).toBe(stats.liveBytes + stats.blankBytes);
	});
});

describe("compaction when the padding passes the threshold", () => {
	it("reclaims the file, defers with a readable issue while the rewrite cannot run, and keeps other sections", () => {
		const { root, file } = stand();
		write(root, "dep/helper.ts", "helper\n");
		write(root, "big.ts", "big\n");

		// Another tool's facts, written by a run of its own: a compaction must copy
		// them through, not decode and drop them.
		const other = openIndex({ root, file });
		other.section<string[]>("fa").set("dep/helper.ts", ["big.ts"]);
		other.flush();

		// `<file>.tmp` is where the rewrite has to write. Occupying it makes the
		// rewrite fail the way a full disk or a read-only cache would.
		const tmp = `${file}.tmp`;
		fs.mkdirSync(tmp);

		const index = openIndex({ root, file });
		const block = 2 * 1024 * 1024;
		// Nine rewrites leave ~18 MB of padding, past the 16 MB floor.
		const compacted = grow(index, "big.ts", block, 9);

		expect(compacted).toBe(0);
		expect(index.issues.length).toBeGreaterThan(0);
		expect(index.issues[0]).toMatch(/compaction deferred/);
		expect(index.stats().compactionPending).toBe(true);
		expect(index.stats().blankBytes).toBeGreaterThan(16 * 1024 * 1024);
		// The records this handle owed are on disk: a failed compaction never costs
		// a write.
		const onDisk = openIndex({ root, file });
		expect(onDisk.section<string>("tool").get("big.ts")).toBe("x".repeat(block + 8));

		// The obstacle goes away; the next write that flushes retries and succeeds.
		fs.rmdirSync(tmp);
		index.section<string>("tool").set("big.ts", "w".repeat(block));
		const flushed = index.flush();
		expect(flushed.compacted).toBe(true);
		expect(flushed.compactionWarning).toBeNull();
		expect(flushed.blankBytesAfter).toBe(0);
		expect(index.stats().compactionPending).toBe(false);

		// What the brief asks of a compacted file: no bigger than the data in it.
		const stats = index.stats();
		expect(stats.blankBytes).toBe(0);
		expect(stats.fileBytes).toBeLessThanOrEqual(stats.liveBytes * 1.5);
		expect(stats.fileBytes).toBe(sizeOf(file));

		const reopened = openIndex({ root, file });
		expect(reopened.issues).toEqual([]);
		expect(reopened.section<string[]>("fa").get("dep/helper.ts")).toEqual(["big.ts"]);
		expect(reopened.section<string>("tool").get("big.ts")).toBe("w".repeat(block));
	}, 60_000);

	it("keeps the records another writer is holding when it compacts", () => {
		const { root, file } = stand();
		write(root, "a.ts", "a\n");
		write(root, "b.ts", "b\n");
		const first = openIndex({ root, file });
		first.section<string>("tool").set("a.ts", "one");
		first.flush();

		const second = openIndex({ root, file });
		// Pending in memory only: the compaction below renames a fresh inode into place
		// under it, and its offsets now point into a file that is gone.
		second.section<string>("tool").set("b.ts", "two");
		first.compact();
		second.flush();

		const reopened = openIndex({ root, file });
		expect(reopened.section<string>("tool").get("a.ts")).toBe("one");
		expect(reopened.section<string>("tool").get("b.ts")).toBe("two");
		expect(reopened.issues).toEqual([]);
		expect(reopened.stats().blankBytes).toBe(0);
	});
});

describe("a compaction that dies halfway", () => {
	it("re-reads the file it did not replace instead of writing the offsets of `<file>.tmp`", () => {
		const { root, file } = stand();
		const tmp = `${file}.tmp`;
		const MB = 1024 * 1024;
		write(root, "a.ts", "a\n");
		write(root, "f.ts", "f\n");

		// This handle's line, far bigger than the one it is rewritten into: the
		// in-place shrink below leaves ~12 MB of padding in front of everything that
		// follows, and that is what a compacted layout takes away.
		const index = openIndex({ root, file });
		index.section<string>("tool").set("a.ts", "a".repeat(12 * MB));
		index.flush();

		// Another tool's line: 16 MB written, 8 MB kept, so its padding (~8 MB) is
		// inside its own byte range. Written by a handle of its own, the way a second
		// tool would.
		const other = openIndex({ root, file });
		other.section<string[]>("fa").set("f.ts", ["f".repeat(16 * MB)]);
		other.flush();
		other.section<string[]>("fa").set("f.ts", ["f".repeat(8 * MB)]);
		other.flush();

		index.section<string>("tool").set("v.ts", "one");
		index.flush();
		index.section<string>("tool").set("z.ts", "zz");
		index.flush();

		// The rewrite writes into `<file>.tmp`; a write that lands on a full disk fails
		// AFTER the records before it have already been given the offsets of that
		// never-renamed file. The marker is on the LAST record of the loop, so a
		// (deliberately huge) failure leaves a dozen moved offsets behind it.
		const realOpen = fs.openSync.bind(fs);
		const tmpFds = new Set<number>();
		vi.spyOn(fs, "openSync").mockImplementation(((target: fs.PathLike, flags?: string | number, mode?: fs.Mode) => {
			const fd = realOpen(target, flags, mode);
			if (String(target) === tmp) tmpFds.add(fd);

			return fd;
		}) as typeof fs.openSync);
		const realWrite = fs.writeSync.bind(fs);
		vi.spyOn(fs, "writeSync").mockImplementation(((
			fd: number,
			buffer: NodeJS.ArrayBufferView | string,
			offset?: number,
			length?: number,
			position?: number | null,
		) => {
			const small = typeof buffer === "string" ? buffer : buffer.byteLength < 64 * 1024;
			const text = small ? buffer.toString() : "";
			if (tmpFds.has(fd) && text.includes("MARKER")) {
				throw Object.assign(new Error("ENOSPC: no space left on device, write"), { code: "ENOSPC" });
			}

			return realWrite(fd, buffer, offset, length, position);
		}) as typeof fs.writeSync);

		// ~20 MB of padding (a.ts below the floor on its own): this shrink is the flush
		// that compacts, and the failure lands in the middle of its loop.
		index.section<string>("tool").set("a.ts", "a");
		index.section<string>("tool").set("c.ts", "MARKER");
		const failed = index.flush();
		expect(failed.compacted).toBe(false);
		expect(failed.compactionWarning).toMatch(/compaction deferred/);
		expect(index.issues.filter(deferred)).toHaveLength(1);
		// The half-written file is not left behind for a later run to rename.
		expect(fs.existsSync(tmp)).toBe(false);

		// Keep the obstacle up: nothing below may be repaired by a compaction that
		// suddenly succeeds, because the corruption is what has to show.
		fs.mkdirSync(tmp);
		vi.restoreAllMocks();

		// The same handle now writes a record whose offset the failed loop had already
		// moved: with a stale pointer that write lands in another tool's line.
		index.section<string>("tool").set("v.ts", "two");
		index.flush();

		const reopened = openIndex({ root, file });
		expect(reopened.issues).toEqual([]);
		// The foreign line is untouched, byte for byte.
		expect(reopened.section<string[]>("fa").get("f.ts")).toEqual(["f".repeat(8 * MB)]);
		expect(reopened.section<string>("tool").get("a.ts")).toBe("a");
		expect(reopened.section<string>("tool").get("v.ts")).toBe("two");
		// The record the failed flush never got to was still pending, not lost.
		expect(reopened.section<string>("tool").get("c.ts")).toBe("MARKER");
		expect(reopened.section<string>("tool").get("z.ts")).toBe("zz");
	}, 120_000);
});

describe("a compaction that failed", () => {
	it("stops being pending once another writer takes the padding away", () => {
		const { root, file } = stand();
		write(root, "a.ts", "a\n");
		const first = openIndex({ root, file });
		first.section<string>("tool").set("a.ts", "seed");
		first.flush();
		// The rewrite cannot run: `<file>.tmp` is occupied, the way a full disk or a
		// read-only cache would block it.
		fs.mkdirSync(`${file}.tmp`);
		first.section<string>("tool").set("a.ts", "x".repeat(16 * 1024 * 1024 + 1024));
		first.flush();
		// In place, so the old line becomes padding and the file does not grow.
		first.section<string>("tool").set("a.ts", "y");
		first.flush();
		expect(first.issues.filter(deferred)).toHaveLength(1);
		expect(first.stats().compactionPending).toBe(true);

		// A second writer compacts the file: the padding is gone, and so is the inode
		// this handle's offsets belonged to.
		fs.rmdirSync(`${file}.tmp`);
		const second = openIndex({ root, file });
		second.compact();

		first.section<string>("tool").set("a.ts", "zz");
		const flushed = first.flush();
		expect(flushed.compacted).toBe(false);
		expect(first.stats().blankBytes).toBeLessThan(16 * 1024 * 1024);
		// Nothing is due any more, so nothing is pending: the flag describes the padding
		// it was set for, and that padding is not there.
		expect(first.stats().compactionPending).toBe(false);
	});

	it("is retried only once the padding has grown past what failed", () => {
		const { root, file } = stand();
		write(root, "a.ts", "a\n");
		const index = openIndex({ root, file });
		index.section<string>("tool").set("a.ts", "seed");
		index.flush();
		fs.mkdirSync(`${file}.tmp`);
		index.section<string>("tool").set("a.ts", "x".repeat(16 * 1024 * 1024 + 1024));
		index.flush();
		index.section<string>("tool").set("a.ts", "y");
		index.flush();
		expect(index.issues.filter(deferred)).toHaveLength(1);
		expect(index.stats().compactionPending).toBe(true);

		// A write that lands in place and leaves LESS padding than the failed attempt
		// saw: this obstacle is still there, so retrying would only burn the same
		// megabytes and print the same line again.
		index.section<string>("tool").set("a.ts", "yy");
		const unchanged = index.flush();
		expect(unchanged.compacted).toBe(false);
		expect(unchanged.compactionWarning).toBeNull();
		expect(index.issues.filter(deferred)).toHaveLength(1);

		// A new record is appended without blanking anything: the padding did not grow.
		index.section<string>("tool").set("d.ts", "w".repeat(2 * 1024 * 1024));
		expect(index.flush().compactionWarning).toBeNull();
		expect(index.issues.filter(deferred)).toHaveLength(1);

		// Its shrink leaves ~2 MB of new padding, which is worth another attempt.
		index.section<string>("tool").set("d.ts", "ww");
		const grown = index.flush();
		expect(grown.compacted).toBe(false);
		expect(grown.compactionWarning).toMatch(/compaction deferred/);

		// And the retry is not a one-shot: with the obstacle gone it still lands.
		fs.rmdirSync(`${file}.tmp`);
		// Too big for the line it has: appended, and the old line becomes padding.
		index.section<string>("tool").set("d.ts", "w".repeat(3 * 1024 * 1024));
		expect(index.flush().compacted).toBe(true);
		expect(index.stats().compactionPending).toBe(false);
		const reopened = openIndex({ root, file });
		expect(reopened.issues).toEqual([]);
		expect(reopened.section<string>("tool").get("a.ts")).toBe("yy");
		expect(reopened.section<string>("tool").get("d.ts")).toBe("w".repeat(3 * 1024 * 1024));
	});

	it("lets an explicit compact() clear the backoff a failed attempt left behind", () => {
		const { root, file } = stand();
		const MB = 1024 * 1024;
		write(root, "a.ts", "a\n");
		const index = openIndex({ root, file });
		index.section<string>("tool").set("a.ts", "seed");
		index.flush();
		// The rewrite cannot run: `<file>.tmp` is occupied, the way a full disk or a
		// read-only cache would block it.
		fs.mkdirSync(`${file}.tmp`);
		index.section<string>("tool").set("a.ts", "x".repeat(40 * MB));
		index.flush();
		// In place, so the old line becomes ~40 MB of padding, and the attempt that fails
		// on it is what the backoff remembers.
		index.section<string>("tool").set("a.ts", "y");
		index.flush();
		expect(index.issues.filter(deferred)).toHaveLength(1);
		expect(index.stats().blankBytes).toBeGreaterThan(39 * MB);
		// A big LIVE record, written into that padding: the padding drops to ~20 MB — still
		// past the floor, but not past what the failed attempt saw, so the backoff holds it
		// back. The point of this step is that it does NOT clear the backoff on the way.
		index.section<string>("tool").set("a.ts", "r".repeat(20 * MB));
		const held = index.flush();
		expect(held.compacted).toBe(false);
		expect(held.compactionWarning).toBeNull();

		// The obstacle goes away and the caller asks for the rewrite itself: it lands, and
		// the 20 MB record survives it.
		fs.rmdirSync(`${file}.tmp`);
		index.compact();
		expect(index.stats().blankBytes).toBe(0);
		expect(index.stats().fileBytes).toBeGreaterThan(20 * MB);

		// ONE flush, and the padding it leaves (~20 MB) is past the 16 MB floor but BELOW
		// the size the failed attempt saw: no quieter flush runs in between, so nothing
		// but the reset can lift the backoff. The file that attempt described was replaced
		// by the compact(), so a size it still refuses is a compaction nobody can trigger.
		index.section<string>("tool").set("a.ts", "y");
		const flushed = index.flush();
		expect(flushed.compacted).toBe(true);
		expect(flushed.compactionWarning).toBeNull();
		expect(index.stats().compactionPending).toBe(false);
	}, 120_000);
});

describe("tombstones", () => {
	it("reports the files that are gone, counts them, and keeps their sections until an owner drops them", () => {
		const { root, file } = stand();
		const gone = write(root, "gone.ts", "gone\n");
		write(root, "stays.ts", "stays\n");
		const index = openIndex({ root, file });
		index.section<string[]>("fa").set("gone.ts", ["stays.ts"]);
		index.section<string[]>("fa").set("stays.ts", ["gone.ts"]);
		index.flush();

		fs.rmSync(gone);
		expect(index.scan().removed).toEqual(["gone.ts"]);
		index.flush();

		expect(index.tombstones()).toEqual(["gone.ts"]);
		expect(index.stats().tombstones).toBe(1);
		expect(index.stats().records).toBe(1);
		// The tombstone still carries the section: its owner decides, and a tool that
		// was not part of this run may still want it.
		expect(index.section<string[]>("fa").get("gone.ts")).toEqual(["stays.ts"]);

		// Dropping the last section makes the record worth nothing: compaction is what
		// finally removes the line.
		expect(index.section<string[]>("fa").delete("gone.ts")).toBe(true);
		expect(index.section<string[]>("fa").delete("gone.ts")).toBe(false);
		index.flush();
		expect(index.tombstones()).toEqual(["gone.ts"]);
		index.compact();

		const reopened = openIndex({ root, file });
		expect(reopened.tombstones()).toEqual([]);
		expect(reopened.section<string[]>("fa").get("stays.ts")).toEqual(["gone.ts"]);
		expect(reopened.stats().records).toBe(1);
	});
});
