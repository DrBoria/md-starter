import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { openIndex } from "../node/file-index";

// The TOC records where each section value sits INSIDE its record line, and a read
// that has a span never decodes the rest of the line. These tests pin the two halves of
// that contract: the offsets always describe the bytes that are on disk (a handle that
// read a value must not leave the next reader without its span), and a span that does
// not decode is recovered from the line instead of answering `undefined`.

const stands: string[] = [];

const stand = (): { root: string; file: string; toc: string } => {
	const base = fs.mkdtempSync(path.join(os.tmpdir(), "utils-toc-spans-"));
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

type TocRecord = { p: string; o: number; b: number; x?: Record<string, [number, number]> };
type Toc = { records: TocRecord[]; seal: { bytes: number; mtimeMs: number } };

const tocOf = (toc: string): Toc => JSON.parse(fs.readFileSync(toc, "utf8")) as Toc;

// Parsed value of a byte range, `undefined` when it is not JSON at all.
const decode = (text: string): { value: unknown } | undefined => {
	try {
		return { value: JSON.parse(text) as unknown };
	} catch {
		return undefined;
	}
};

// Every span of the TOC decoded from the BYTES it points at (the offsets are byte
// offsets, so a string slice would drift on the first non-ASCII line). Returns the
// problems found: a span that does not decode to an object, a line whose range does
// not hold that record, a section the line carries but the TOC does not name.
const tocProblems = (file: string, toc: string): string[] => {
	const bytes = fs.readFileSync(file);
	const problems: string[] = [];
	const { records } = tocOf(toc);
	for (const item of records) {
		const line = bytes.subarray(item.o, item.o + item.b).toString("utf8").trimEnd();
		const parsed: unknown = (() => {
			try {
				return JSON.parse(line);
			} catch {
				return undefined;
			}
		})();
		if (typeof parsed !== "object" || parsed === null || (parsed as { p?: unknown }).p !== item.p) {
			problems.push(`${item.p}: line range does not hold this record`);
			continue;
		}
		const sections = Object.keys((parsed as { x?: Record<string, unknown> }).x ?? {});
		const named = Object.keys(item.x ?? {});
		for (const name of sections) if (!named.includes(name)) problems.push(`${item.p}: no span for "${name}"`);
		for (const name of named) {
			const [from, to] = item.x?.[name] ?? [0, 0];
			const text = bytes.subarray(item.o + from, item.o + to).toString("utf8");
			const inside = decode(text);
			if (!sections.includes(name)) {
				problems.push(`${item.p}: span for "${name}" names no section in the line`);
				continue;
			}
			if (inside === undefined) {
				problems.push(`${item.p}: span for "${name}" does not decode`);
				continue;
			}
			// The span has to reach the value the line holds under that name — not just
			// something that happens to be JSON.
			const whole = (parsed as { x: Record<string, unknown> }).x[name];
			if (JSON.stringify(inside.value) !== JSON.stringify(whole))
				problems.push(`${item.p}: span for "${name}" points at another value`);
		}
	}

	return problems;
};

describe("TOC section spans describe the line on disk", () => {
	// The failure this file exists for: reading a section used to consume its span, and
	// the next writer persisted that consumed map as if it were the line's layout — so a
	// handle that only READ a section left every other reader without an offset for it.
	// Three handles in a row: a writer, a reader that rewrites one record, another reader.
	it("keeps the span of a section that was only read by an earlier handle", () => {
		const { root, file } = stand();
		seed(root, ["a.ts", "b.ts", "c.ts"]);
		const names = ["entities", "fa", "utils"];
		const value = (section: string, name: string): { v: number; tool: string; file: string } => ({
			v: 1,
			tool: section,
			file: name,
		});

		const writer = openIndex({ root, file });
		writer.scan();
		for (const name of ["a.ts", "b.ts", "c.ts"])
			for (const section of names) writer.section(section).set(name, value(section, name));
		writer.flush();

		// Reads every `entities` value, then rewrites ONE record's `fa` section.
		const reader = openIndex({ root, file });
		for (const name of ["a.ts", "b.ts", "c.ts"]) expect(reader.section("entities").get(name)).toEqual(value("entities", name));
		reader.section("fa").set("a.ts", { v: 2, tool: "fa", file: "a.ts" });
		reader.flush();

		const last = openIndex({ root, file });
		for (const name of ["b.ts", "c.ts"])
			for (const section of names) expect(last.section(section).get(name)).toEqual(value(section, name));
		expect(last.section("fa").get("a.ts")).toEqual({ v: 2, tool: "fa", file: "a.ts" });
		expect(tocProblems(file, `${file}.toc.json`)).toEqual([]);
	});

	// The number spellings are the reason a span cannot be recomputed from a re-serialised
	// value: `1e-7` stays `1e-7` on disk only as long as nobody rewrites those bytes.
	it("keeps the spans of untouched non-ASCII and number spellings when a neighbour changes", () => {
		const { root, file, toc } = stand();
		seed(root, ["ru.ts", "nums.ts", "other.ts"]);
		const text = "привет, мир ".repeat(100);
		const index = openIndex({ root, file });
		index.scan();
		index.section("owner").set("ru.ts", { text, tail: "конец" });
		index.section("owner").set("nums.ts", { tiny: 1e-7, zero: 0, one: 1 });
		index.section("owner").set("other.ts", { plain: true });
		index.flush();

		// Spellings only a foreign writer produces: the same numbers, written differently.
		const lines = fs.readFileSync(file, "utf8").split("\n");
		const spelled = lines.map((line) =>
			line.includes('"nums.ts"') ? line.replace('"zero":0', '"zero":-0').replace('"one":1', '"one":1.0') : line,
		);
		fs.writeFileSync(file, spelled.join("\n"));

		// A handle that had to scan (the TOC above is stale) and READ a value before it
		// writes another record: the offsets of what it read must still reach the TOC, so
		// the layout has to be a copy of the offsets and not the read set itself.
		const second = openIndex({ root, file });
		expect(second.section("owner").get("nums.ts")).toEqual({ tiny: 1e-7, zero: -0, one: 1 });
		second.section("owner").set("other.ts", { plain: "changed", extra: [1, 2] });
		second.flush();
		expect(tocProblems(file, toc)).toEqual([]);

		const third = openIndex({ root, file });
		expect(third.section("owner").get("ru.ts")).toEqual({ text, tail: "конец" });
		expect(third.section("owner").get("nums.ts")).toEqual({ tiny: 1e-7, zero: -0, one: 1 });
		expect(tocProblems(file, toc)).toEqual([]);
		// The bytes on disk still spell the original numbers: the span has to point at them.
		const line = fs
			.readFileSync(file, "utf8")
			.split("\n")
			.find((entry) => entry.includes('"nums.ts"'));
		expect(line).toContain("1e-7");
		expect(line).toContain("-0");
		expect(line).toContain("1.0");
	});

	it("writes spans that decode against the file after a flush and a compaction", () => {
		const { root, file, toc } = stand();
		seed(root, ["a.ts", "b.ts", "c.ts", "d.ts"]);
		const index = openIndex({ root, file });
		index.scan();
		index.section("owner").set("a.ts", { words: ["один", "два"], ascii: "plain" });
		index.section("owner").set("b.ts", { nested: { deep: [1, 2, 3] } });
		index.flush();
		expect(tocProblems(file, toc)).toEqual([]);

		index.section("other").set("c.ts", "строка");
		index.section("owner").set("b.ts", { nested: { deep: [4] } });
		index.flush();
		expect(tocProblems(file, toc)).toEqual([]);

		index.compact();
		expect(tocProblems(file, toc)).toEqual([]);
		const reopened = openIndex({ root, file });
		expect(reopened.section("owner").get("b.ts")).toEqual({ nested: { deep: [4] } });
		expect(reopened.section("other").get("c.ts")).toBe("строка");
	});

	// A record line may hold a key named "x" INSIDE a section value (a tool's facts about
	// one). Locating the section object by searching for the first `"x":` finds that inner
	// key instead, and every offset after it is wrong.
	it("finds the section object of a line whose value contains a nested \"x\" key", () => {
		const { root, file, toc } = stand();
		seed(root, ["a.ts", "b.ts"]);
		const index = openIndex({ root, file });
		index.scan();
		index.section("entities").set("a.ts", { attrs: { key: null, x: null }, tail: "конец" });
		index.section("fa").set("a.ts", { v: 1, tool: "fa" });
		index.section("entities").set("b.ts", { plain: 1 });
		index.flush();
		expect(tocProblems(file, toc)).toEqual([]);

		// A line written by someone else, with the inner key BEFORE the section object: the
		// first `"x":` of this line is the one inside "meta", so a search-based locator
		// finds no sections at all. The values are still read — whole line, no offsets.
		fs.appendFileSync(
			file,
			`{"p":"c.ts","m":1,"s":1,"h":"h","meta":{"x":null},"x":{"entities":{"v":1}}}\n`,
		);
		// The same line twice over: no offsets may be guessed from it.
		fs.appendFileSync(
			file,
			`{"p":"d.ts","m":1,"s":1,"h":"h","x":{"entities":{"v":2}},"x":{"entities":{"v":3}}}\n`,
		);

		const reopened = openIndex({ root, file });
		expect(reopened.section("entities").get("a.ts")).toEqual({ attrs: { key: null, x: null }, tail: "конец" });
		expect(reopened.section("fa").get("a.ts")).toEqual({ v: 1, tool: "fa" });
		expect(reopened.section("entities").get("b.ts")).toEqual({ plain: 1 });
		expect(reopened.section("entities").get("c.ts")).toEqual({ v: 1 });
		expect(reopened.issues.join("|")).toContain('several "x" members');
	});

	// A TOC that lost a span (an older writer, a hand edit) must not turn into an
	// `undefined` answer: the line still holds the value, and the reader says so.
	it("recovers a value whose span the TOC does not carry, and reports it", () => {
		const { root, file, toc } = stand();
		seed(root, ["a.ts", "b.ts"]);
		const index = openIndex({ root, file });
		index.scan();
		index.section("entities").set("a.ts", { v: 1, tool: "eu" });
		index.section("fa").set("a.ts", { v: 1, tool: "fa" });
		index.flush();

		const damaged = tocOf(toc);
		for (const item of damaged.records) if (item.x) delete item.x.entities;
		fs.writeFileSync(toc, JSON.stringify(damaged));

		const reopened = openIndex({ root, file });
		expect(reopened.section("entities").get("a.ts")).toEqual({ v: 1, tool: "eu" });
		expect(reopened.issues.join("|")).toContain("entities");

		// The fallback also repairs the TOC for the next reader: the write that follows
		// persists the layout the line really has, so the damage does not outlive it.
		reopened.section("fa").set("b.ts", { v: 1, tool: "fa" });
		reopened.flush();
		expect(tocProblems(file, toc)).toEqual([]);
	});

	it("recovers a value whose span decodes to nothing, and reports it", () => {
		const { root, file, toc } = stand();
		// A dozen records, and the damaged one is not among the ones the TOC check samples
		// (first, middle, last, the shortest): the TOC is adopted, the span is reached and
		// has to be recovered — the case where a reader used to answer `undefined`.
		seed(
			root,
			Array.from({ length: 12 }, (_, i) => `f${i}.ts`),
		);
		const index = openIndex({ root, file });
		index.scan();
		for (let i = 0; i < 12; i += 1)
			index.section("entities").set(`f${i}.ts`, { v: 1, tool: "eu", facts: i === 3 ? "x".repeat(4096) : `f${i}` });
		index.flush();

		const damaged = tocOf(toc);
		for (const item of damaged.records)
			if (item.p === "f3.ts" && item.x?.entities) item.x.entities = [item.x.entities[0] + 1, item.x.entities[1]];
		fs.writeFileSync(toc, JSON.stringify(damaged));

		const reopened = openIndex({ root, file });
		expect(reopened.tocInfo().accepted).toBeGreaterThan(0);
		expect(reopened.section("entities").get("f3.ts")).toEqual({ v: 1, tool: "eu", facts: "x".repeat(4096) });
		expect(reopened.tocInfo().fallbacks).toBe(1);
		expect(reopened.issues.length).toBeGreaterThan(0);
	});

	// The check that keeps a TOC whose offsets drifted from being adopted at all: the
	// offsets are compared with the bytes on open, and a TOC that fails is scanned past.
	it("refuses a TOC whose offsets drifted, and says why", () => {
		const { root, file, toc } = stand();
		seed(root, ["a.ts", "b.ts"]);
		const index = openIndex({ root, file });
		index.scan();
		index.section("entities").set("a.ts", { v: 1, tool: "eu", facts: "FACTS" });
		index.section("fa").set("b.ts", { v: 1, tool: "fa" });
		index.flush();
		expect(tocProblems(file, toc)).toEqual([]);

		const damaged = tocOf(toc);
		for (const item of damaged.records)
			// Still inside the line, so the bounds check passes and only the bytes tell.
			if (item.x?.entities) item.x.entities = [item.x.entities[0] + 2, item.x.entities[1]];
		fs.writeFileSync(toc, JSON.stringify(damaged));

		const reopened = openIndex({ root, file });
		expect(reopened.tocInfo().accepted).toBe(0);
		expect(reopened.tocInfo().rejected).toBeDefined();
		expect(reopened.issues.join("|")).toContain("the TOC was ignored and the file was scanned");
		expect(reopened.section("entities").get("a.ts")).toEqual({ v: 1, tool: "eu", facts: "FACTS" });
	});

	// The same verdict for a record far too long to parse on every open (a real `fa-peers`
	// section runs to a hundred kilobytes): the offsets are checked against the bytes
	// around them instead, which a drifted offset cannot survive.
	it("refuses a drifted offset on a record too long to parse whole", () => {
		const { root, file, toc } = stand();
		seed(root, ["big.ts"]);
		const index = openIndex({ root, file });
		index.scan();
		const facts = "y".repeat(70 * 1024);
		index.section("fa-peers").set("big.ts", { v: 1, tool: "fa", facts });
		index.section("utils").set("big.ts", { v: 1, tool: "uu" });
		index.flush();
		expect(tocProblems(file, toc)).toEqual([]);

		const damaged = tocOf(toc);
		for (const item of damaged.records)
			if (item.x?.["fa-peers"]) item.x["fa-peers"] = [item.x["fa-peers"][0] + 2, item.x["fa-peers"][1]];
		fs.writeFileSync(toc, JSON.stringify(damaged));

		const reopened = openIndex({ root, file });
		expect(reopened.tocInfo().accepted).toBe(0);
		expect(reopened.tocInfo().rejected).toBeDefined();
		expect(reopened.section("fa-peers").get("big.ts")).toEqual({ v: 1, tool: "fa", facts });
	});
});
