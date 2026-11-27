import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { openIndex } from "../node/file-index";

// load() can rebuild the handle from the TOC next to the index file instead of
// decoding every line. These tests pin the contract: the TOC is only adopted when
// it describes exactly the file on disk, and an adopted TOC answers what the scan
// answers — byte offsets included, which is where a line holding non-ASCII text
// would break a character-offset TOC.

const stands: string[] = [];

const stand = (): { root: string; file: string; toc: string } => {
	const base = fs.mkdtempSync(path.join(os.tmpdir(), "utils-toc-"));
	stands.push(base);
	const root = path.join(base, "root");
	fs.mkdirSync(root, { recursive: true });
	const file = path.join(base, "index.jsonl");

	return { root, file, toc: `${file}.toc.json` };
};

afterEach(() => {
	for (const dir of stands.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

const write = (root: string, rel: string, content: string): void => {
	const abs = path.join(root, rel);
	fs.mkdirSync(path.dirname(abs), { recursive: true });
	fs.writeFileSync(abs, content);
};

const seed = (root: string, names: string[]): void => {
	for (const name of names) write(root, name, `export const ${name.replace(/\W/g, "_")} = 1;\n`);
};

// An index whose records carry sections and whose TOC is on disk: the handle that
// wrote it is closed, so every read below starts from the files.
const primed = (root: string, file: string): void => {
	seed(root, ["a.ts", "b.ts", "c.ts"]);
	const index = openIndex({ root, file });
	index.scan();
	index.section("owner").set("a.ts", { words: ["один", "два"], ascii: "plain" });
	index.section("owner").set("b.ts", { nested: { deep: [1, 2, 3] } });
	index.flush();
};

describe("TOC (table of contents next to the index)", () => {
	it("is written by a flush and answers what the scan answers", () => {
		const { root, file, toc } = stand();
		primed(root, file);
		expect(fs.existsSync(toc)).toBe(true);

		const fromToc = openIndex({ root, file });
		const scanned = (() => {
			fs.renameSync(toc, `${toc}.away`);
			const index = openIndex({ root, file });
			fs.renameSync(`${toc}.away`, toc);

			return index;
		})();

		expect(fromToc.paths()).toEqual(scanned.paths());
		expect(fromToc.stats()).toEqual(scanned.stats());
		expect(fromToc.section("owner").get("a.ts")).toEqual({ words: ["один", "два"], ascii: "plain" });
		expect(fromToc.section("owner").get("b.ts")).toEqual({ nested: { deep: [1, 2, 3] } });
		expect(fromToc.record("a.ts")).toEqual(scanned.record("a.ts"));
	});

	// The whole point of byte offsets: the section value of a line holding non-ASCII
	// text must land where the scan puts it, and a value AFTER such a line must not
	// drift by the multi-byte amount.
	it("reads section values of non-ASCII lines at the offsets a scan records", () => {
		const { root, file } = stand();
		seed(root, ["ru.ts", "after.ts"]);
		const index = openIndex({ root, file });
		index.scan();
		const long = "привет ".repeat(200);
		index.section("owner").set("ru.ts", { text: long, tail: "конец" });
		index.section("owner").set("after.ts", { text: "после", tail: "ok" });
		index.flush();

		const reopened = openIndex({ root, file });
		expect(reopened.section("owner").get("ru.ts")).toEqual({ text: long, tail: "конец" });
		expect(reopened.section("owner").get("after.ts")).toEqual({ text: "после", tail: "ok" });
	});

	it("is not adopted when the file it describes moved", () => {
		const { root, file, toc } = stand();
		primed(root, file);
		const before = fs.statSync(file);
		// Same inode, longer line, and the mtime put back where it was: the size is the
		// only signal left, and it has to be enough — an adopted TOC would answer with the
		// value this line no longer holds.
		const raw = fs.readFileSync(file, "utf8");
		const lines = raw.split("\n");
		const at = lines.findIndex((line) => line.includes('"a.ts"'));
		lines[at] = lines[at].replace('"ascii":"plain"', '"ascii":"plainer"');
		fs.writeFileSync(file, lines.join("\n"));
		fs.utimesSync(file, before.atimeMs / 1000, before.mtimeMs / 1000);
		expect(fs.statSync(file).size).not.toBe(before.size);

		const reopened = openIndex({ root, file });
		expect(reopened.section("owner").get("a.ts")).toEqual({ words: ["один", "два"], ascii: "plainer" });
	});

	it("is not adopted after the handle itself rewrote the file", () => {
		const { root, file, toc } = stand();
		primed(root, file);
		seed(root, ["d.ts"]);
		const index = openIndex({ root, file });
		index.section("owner").set("d.ts", { fresh: 1 });
		index.flush();
		index.compact();

		const reopened = openIndex({ root, file });
		expect(reopened.section("owner").get("d.ts")).toEqual({ fresh: 1 });
		expect(reopened.stats().records).toBe(4);
	});

	it("survives its own compaction and a write by another handle", () => {
		const { root, file, toc } = stand();
		primed(root, file);
		const first = openIndex({ root, file });
		first.section("other").set("c.ts", "c-value");
		first.flush();
		first.compact();
		expect(fs.existsSync(toc)).toBe(true);

		const second = openIndex({ root, file });
		second.section("owner").set("c.ts", { late: true });
		second.flush();

		const third = openIndex({ root, file });
		expect(third.section("owner").get("a.ts")).toEqual({ words: ["один", "два"], ascii: "plain" });
		expect(third.section("owner").get("c.ts")).toEqual({ late: true });
		expect(third.section("other").get("c.ts")).toBe("c-value");
	});

	it("reports the line diagnostics the scan reported", () => {
		const { root, file } = stand();
		seed(root, ["a.ts"]);
		const index = openIndex({ root, file });
		index.scan();
		index.section("owner").set("a.ts", 1);
		index.flush();
		// A hand-written duplicate and an unknown member are load-time diagnostics; they
		// have to travel with the TOC, or a TOC-backed handle would report a cleaner file
		// than the one on disk.
		const line = fs
			.readFileSync(file, "utf8")
			.split("\n")
			.find((entry) => entry.includes('"a.ts"'));
		fs.appendFileSync(file, `${line}\n{"p":"b.ts","m":1,"s":1,"h":"x","weird":1}\n`);

		const scanned = (() => {
			const absent = openIndex({ root, file });
			return absent.issues.slice();
		})();
		expect(scanned.length).toBeGreaterThan(0);
		const withToc = openIndex({ root, file });
		expect(withToc.issues.length).toBeGreaterThan(0);
		expect(withToc.issues.join("|")).toBe(scanned.join("|"));
	});

	it("is ignored when it is damaged, and the file is scanned instead", () => {
		const { root, file, toc } = stand();
		primed(root, file);
		const good = openIndex({ root, file }).stats();
		for (const damage of ["", "{", '{"v":1}', JSON.stringify({ v: 1, root, seal: { bytes: 0, mtimeMs: 0 }, records: [] })]) {
			fs.writeFileSync(toc, damage);
			expect(openIndex({ root, file }).stats()).toEqual(good);
		}
		fs.rmSync(toc);
		expect(openIndex({ root, file }).stats()).toEqual(good);
	});
});
