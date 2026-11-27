import { afterEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { factsFor, pruneFacts, SECTION_NAME } = require("../dist/index-facts.js");
const { forgetIndexes } = require("@md-code/utils/node/index-cache");
const { openIndex } = require("@md-code/utils/node/file-index");

// What a run does with the records of files that moved, were renamed or were
// deleted. A record describes one PATH: after `src/a.ts` becomes `lib/a.ts`, the
// old line is the facts of a file that no longer exists, and only this tool may
// drop its own section from it. Real files and a real index file: the decision is
// made from the disk, so the disk is what the test provides.

const source = (name: string) => `export const ${name} = (value: number): number => value * 2 + 1;\n`;

const roots: string[] = [];

const workspace = (files: { [rel: string]: string }): string => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "uu-prune-"));
	roots.push(root);
	for (const [rel, content] of Object.entries(files)) {
		const abs = path.join(root, rel);
		fs.mkdirSync(path.dirname(abs), { recursive: true });
		fs.writeFileSync(abs, content);
	}

	return root;
};

// A whole process holds one handle per index file, so a test that starts a "new
// run" has to drop it, exactly the way a new process would.
const nextRun = (): void => forgetIndexes();

const configOf = (root: string) => ({
	root,
	index: path.join(root, ".turbo", "md-code", "file-index.jsonl"),
	tsconfig: null,
	thresholds: { error: 0.9, warning: 0.75 },
	weights: { signature: 1 },
	parts: false,
});

const entriesOf = (root: string, rels: string[]) => rels.map((rel) => ({ file: path.join(root, rel), rel }));

const runFacts = (config: { root: string }, rels: string[]) => factsFor(entriesOf(config.root, rels), config);

const runPrune = (config: { root: string }, rels: string[]) => pruneFacts(config, entriesOf(config.root, rels));

const lines = (config: { index: string }): string[] => {
	const file = String(config.index);

	return fs.existsSync(file)
		? fs
				.readFileSync(file, "utf8")
				.split("\n")
				.filter((line) => line.trim() !== "")
		: [];
};

const recordOf = (config: { index: string }, rel: string): { d?: boolean; x?: { [name: string]: unknown } } | null => {
	const line = lines(config).find((one) => one.includes(`"p":"${rel}"`));

	return line === undefined ? null : JSON.parse(line);
};

// The parser records the path it read the file from, and that is the one thing two
// identical files in different directories cannot share.
const withoutPath = (facts: { [key: string]: unknown }[]): { [key: string]: unknown }[] =>
	facts.map((fact) => {
		const copy = { ...fact };
		delete copy.path;

		return copy;
	});

const move = (root: string, from: string, to: string): void => {
	const target = path.join(root, to);
	fs.mkdirSync(path.dirname(target), { recursive: true });
	fs.renameSync(path.join(root, from), target);
};

afterEach(() => {
	forgetIndexes();
	for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true });
});

describe("a file that moved to another directory", () => {
	it("keeps the other files, writes the new path and drops the facts of the old one", () => {
		const root = workspace({ "src/a.ts": source("a"), "src/b.ts": source("b") });
		const config = configOf(root);
		const cold = runFacts(config, ["src/a.ts", "src/b.ts"]);
		expect(cold.written).toBe(2);
		const untouched = lines(config).find((line) => line.includes(`"p":"src/b.ts"`));

		nextRun();
		move(root, "src/a.ts", "lib/a.ts");
		const warm = runFacts(config, ["src/b.ts", "lib/a.ts"]);

		// Only the file with a new path is parsed: the other one is answered by its
		// record, key for key.
		expect(warm.written).toBe(1);
		expect(warm.bytes).toBeGreaterThan(0);
		expect(warm.descriptors.size).toBe(2);
		expect(warm.descriptors.get("src/b.ts")).toEqual(cold.descriptors.get("src/b.ts"));
		expect(withoutPath(warm.descriptors.get("lib/a.ts"))).toEqual(withoutPath(cold.descriptors.get("src/a.ts")));
		// Not re-parsed means not rewritten: the untouched record is the same bytes.
		expect(lines(config).find((line) => line.includes(`"p":"src/b.ts"`))).toBe(untouched);

		const pruned = runPrune(config, ["src/b.ts", "lib/a.ts"]);

		expect(pruned.marked).toBe(1);
		expect(pruned.dropped).toBe(1);
		// The old path is a tombstone with no copy of this tool's facts left on it…
		const old = recordOf(config, "src/a.ts");
		expect(old).not.toBeNull();
		expect(old?.d).toBe(true);
		expect(old?.x?.[SECTION_NAME]).toBeUndefined();
		// …and the new path carries the facts that were just written.
		expect(recordOf(config, "lib/a.ts")?.x?.[SECTION_NAME]).toBeDefined();

		nextRun();
		const again = runFacts(config, ["src/b.ts", "lib/a.ts"]);
		expect(again.written).toBe(0);
		expect(again.descriptors).toEqual(warm.descriptors);
	});

	it("leaves the records of another tool on the tombstone alone", () => {
		const root = workspace({ "src/a.ts": source("a") });
		const config = configOf(root);
		runFacts(config, ["src/a.ts"]);
		// A section of a tool that still describes a vanished file: the file index
		// keeps it, and this tool has no business touching it.
		const index = openIndex({ root, file: String(config.index) });
		index.section("fa").set(path.join(root, "src/a.ts"), { v: 1, tool: "fa", facts: { deps: ["src/b.ts"] } });
		index.flush();
		nextRun();
		fs.rmSync(path.join(root, "src/a.ts"));

		expect(runPrune(config, [])).toMatchObject({ marked: 1, dropped: 1 });
		expect(recordOf(config, "src/a.ts")?.x?.fa).toBeDefined();
	});
});

describe("a file renamed inside its directory", () => {
	it("treats it like any other new path", () => {
		const root = workspace({ "src/a.ts": source("a"), "src/b.ts": source("b") });
		const config = configOf(root);
		runFacts(config, ["src/a.ts", "src/b.ts"]);
		nextRun();
		move(root, "src/a.ts", "src/c.ts");

		const warm = runFacts(config, ["src/b.ts", "src/c.ts"]);
		const pruned = runPrune(config, ["src/b.ts", "src/c.ts"]);

		expect(warm.written).toBe(1);
		expect(pruned).toMatchObject({ marked: 1, dropped: 1 });
		expect(recordOf(config, "src/a.ts")?.d).toBe(true);
		expect(recordOf(config, "src/a.ts")?.x).toBeUndefined();
		expect(recordOf(config, "src/c.ts")?.x?.[SECTION_NAME]).toBeDefined();
	});
});

describe("a deleted file", () => {
	it("keeps a record with nothing of this tool's on it", () => {
		const root = workspace({ "src/a.ts": source("a"), "src/b.ts": source("b") });
		const config = configOf(root);
		runFacts(config, ["src/a.ts", "src/b.ts"]);
		nextRun();
		fs.rmSync(path.join(root, "src/b.ts"));

		const warm = runFacts(config, ["src/a.ts"]);

		expect(warm.written).toBe(0);
		expect(runPrune(config, ["src/a.ts"])).toMatchObject({ marked: 1, dropped: 1 });
		expect(recordOf(config, "src/b.ts")?.d).toBe(true);
		expect(recordOf(config, "src/b.ts")?.x).toBeUndefined();
	});
});

describe("a file that comes back with identical content", () => {
	it("is parsed again, and the run matches a run with no index at all", () => {
		const root = workspace({ "src/a.ts": source("a"), "src/b.ts": source("b") });
		const config = configOf(root);
		runFacts(config, ["src/a.ts", "src/b.ts"]);
		nextRun();
		const content = fs.readFileSync(path.join(root, "src/b.ts"), "utf8");
		fs.rmSync(path.join(root, "src/b.ts"));
		runFacts(config, ["src/a.ts"]);
		runPrune(config, ["src/a.ts"]);
		expect(recordOf(config, "src/b.ts")?.x).toBeUndefined();

		nextRun();
		fs.writeFileSync(path.join(root, "src/b.ts"), content);
		const back = runFacts(config, ["src/a.ts", "src/b.ts"]);

		// Conservative on purpose: a file that reappears is parsed, never guessed to be
		// the one the old record described.
		expect(back.written).toBe(1);
		// The same files, parsed with no usable index at all: a fresh file is the cold
		// path (and writes its own records, which is what keeps the two comparable).
		const cold = factsFor(entriesOf(root, ["src/a.ts", "src/b.ts"]), { ...config, index: path.join(root, "cold.jsonl") });

		expect(back.descriptors).toEqual(cold.descriptors);
		expect(recordOf(config, "src/b.ts")?.d).toBeUndefined();
		expect(recordOf(config, "src/b.ts")?.x?.[SECTION_NAME]).toBeDefined();
	});
});

describe("the index after ten moves", () => {
	it("does not grow", () => {
		const root = workspace({ "src/a.ts": source("a"), "keep/b.ts": source("b") });
		const config = configOf(root);
		runFacts(config, ["src/a.ts", "keep/b.ts"]);
		nextRun();
		let rel = "src/a.ts";
		for (let step = 1; step <= 10; step += 1) {
			const target = `step${step}/a.ts`;
			move(root, rel, target);
			rel = target;
			const list = ["keep/b.ts", rel];
			runFacts(config, list);
			runPrune(config, list);
			nextRun();
		}
		const index = openIndex({ root, file: String(config.index) });

		// Ten vanished paths, ten tombstones — and one record per file that exists.
		expect(index.stats().records).toBe(2);
		expect(index.tombstones()).toHaveLength(10);
		index.compact();
		const after = openIndex({ root, file: String(config.index) });

		expect(after.tombstones()).toEqual([]);
		expect(after.paths().sort()).toEqual(["keep/b.ts", "step10/a.ts"]);
		// The tombstones carried no facts of this tool's, so the rewrite leaves nothing
		// of them behind: the file weighs exactly what a cold run over the SAME two paths
		// writes, and it holds no padding at all.
		const cold = path.join(root, "cold.jsonl");
		nextRun();
		factsFor(entriesOf(root, ["keep/b.ts", rel]), { ...config, index: cold });

		expect(fs.statSync(String(config.index)).size).toBe(fs.statSync(cold).size);
		expect(after.stats().liveBytes).toBe(fs.statSync(String(config.index)).size);
	});
});
