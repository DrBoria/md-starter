import { afterAll, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { extractEntities } = require("../dist/main.js");
const { rules } = require("../dist/index.js");
const { forgetIndexes } = require("@md-code/utils/node/index-cache");
const { pruneFacts } = require("../dist/index-facts.js");

// Identical members, so the pair is a hard `duplicate` and the rule reports it.
const SHAPE = ["export interface DupShape {", "  alpha: number;", "  beta: string;", "  gamma: boolean;", "}", ""].join(
	"\n",
);

const roots: string[] = [];
const workspace = (): string => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "eu-index-facts-"));
	roots.push(root);
	for (const rel of ["packages/a/one.ts", "packages/b/two.ts"]) {
		const abs = path.join(root, rel);
		fs.mkdirSync(path.dirname(abs), { recursive: true });
		fs.writeFileSync(abs, SHAPE, "utf8");
	}

	return root;
};

const indexPath = (root: string): string => path.join(root, ".turbo", "md-code", "file-index.jsonl");

// Only these keys reach `extractEntities`: the root the index lives under, the
// index itself, and the parser options. Everything else is matcher input and
// must not be able to invalidate a record.
const configOf = (root: string, extra: Record<string, unknown> = {}) => ({
	root,
	index: indexPath(root),
	tsconfig: null,
	requireExported: false,
	...extra,
});

const filesOf = (root: string) =>
	["packages/a/one.ts", "packages/b/two.ts"].map((rel) => ({ file: path.join(root, rel), rel }));

const indexBytes = (root: string): number => fs.statSync(indexPath(root)).size;

const recordsOf = (root: string): Array<Record<string, any>> =>
	fs
		.readFileSync(indexPath(root), "utf8")
		.split("\n")
		.filter(Boolean)
		.map((line) => JSON.parse(line));

// The tool fingerprint of the first record: the witness for stale/valid.
const toolOf = (root: string): string =>
	recordsOf(root)
		.filter((entry) => entry.p === "packages/a/one.ts")
		.map((entry) => entry.x.entities.tool)[0];

const extract = (root: string, extra: Record<string, unknown> = {}) => {
	const config = configOf(root, extra);
	const entities = extractEntities(filesOf(root), config);

	return { config, entities };
};

const findingsFor = (root: string, relPath: string, options: Record<string, unknown>) => {
	const reports: Array<{ messageId: string; data: Record<string, string> }> = [];
	const context = {
		options: [options],
		filename: path.join(root, relPath),
		cwd: root,
		sourceCode: { text: SHAPE },
		report: (descriptor: { messageId: string; data: Record<string, string> }) => reports.push(descriptor),
	};
	const visitors = rules["entities-uniqueness"].create(context);
	visitors["Program:exit"]();

	return reports;
};

const ruleOptions = (root: string, extra: Record<string, unknown> = {}) => ({
	root,
	roots: ["packages"],
	exportPath: "reports/entities-catalog.json",
	...extra,
});

afterAll(() => {
	for (const root of roots) fs.rmSync(root, { recursive: true, force: true });
});

describe("the entities file index", () => {
	it("writes the facts once and serves them from the index afterwards", () => {
		const root = workspace();
		const cold = extract(root);
		expect(cold.entities).toHaveLength(2);
		expect(fs.existsSync(indexPath(root))).toBe(true);
		expect(fs.readFileSync(indexPath(root), "utf8")).toContain('"entities"');
		const bytes = indexBytes(root);

		forgetIndexes();
		const warm = extract(root);
		expect(warm.entities).toEqual(cold.entities);
		expect(indexBytes(root)).toBe(bytes);
	});

	it("does not rewrite anything when nothing changed", () => {
		const root = workspace();
		extract(root);
		const before = fs.readFileSync(indexPath(root), "utf8");
		forgetIndexes();
		extract(root);

		expect(fs.readFileSync(indexPath(root), "utf8")).toBe(before);
	});

	it("keeps the records when a matcher option changes, and drops them when a fact option does", () => {
		const root = workspace();
		extract(root);
		// The fingerprint is stored in every record, so it is the direct witness:
		// same string ⇒ the record was served as-is, new string ⇒ rebuilt.
		const tool = toolOf(root);

		// Thresholds, weights and tuning are matcher input: the facts of a file do
		// not depend on them.
		forgetIndexes();
		extract(root, { thresholds: { error: 0.1, extract: 0.2, warn: 0.3 }, weights: { members: 9 } });
		expect(toolOf(root)).toBe(tool);

		// `requireExported` changes what the parser emits, so every record is stale.
		forgetIndexes();
		extract(root, { requireExported: true });
		expect(toolOf(root)).not.toBe(tool);
	});

	it("rewrites a corrupted index instead of failing", () => {
		const root = workspace();
		fs.mkdirSync(path.dirname(indexPath(root)), { recursive: true });
		fs.writeFileSync(indexPath(root), "this is not json\n{{{}\n", "utf8");

		const { entities } = extract(root);

		expect(entities).toHaveLength(2);
		const lines = fs
			.readFileSync(indexPath(root), "utf8")
			.split("\n")
			.filter(Boolean)
			.map((line) => JSON.parse(line));
		expect(lines[0].v).toBe(1);
		expect(lines.some((record) => record.x && record.x.entities)).toBe(true);
	});

	it("treats an index from another checkout as empty and leaves it untouched", () => {
		const root = workspace();
		fs.mkdirSync(path.dirname(indexPath(root)), { recursive: true });
		const foreign = '{"v":1,"root":"/some/other/checkout"}\n';
		fs.writeFileSync(indexPath(root), foreign, "utf8");
		forgetIndexes();

		const withForeign = extract(root).entities;
		expect(withForeign).toHaveLength(2);
		expect(fs.readFileSync(indexPath(root), "utf8")).toBe(foreign);

		const off = extract(root, { index: "off" }).entities;
		expect(withForeign).toEqual(off);
	});

	it("does not touch the disk when the index is off", () => {
		const root = workspace();
		const { entities } = extract(root, { index: "off" });

		expect(entities).toHaveLength(2);
		expect(fs.existsSync(indexPath(root))).toBe(false);
	});

	it("stores plain records: the schema version, the tool fingerprint and the entity list", () => {
		const root = workspace();
		extract(root);
		const record = fs
			.readFileSync(indexPath(root), "utf8")
			.split("\n")
			.filter(Boolean)
			.map((line) => JSON.parse(line))
			.find((entry) => entry.p === "packages/a/one.ts");

		expect(record.x.entities.v).toBe(1);
		expect(typeof record.x.entities.tool).toBe("string");
		expect(Array.isArray(record.x.entities.facts)).toBe(true);
		expect(record.x.entities.facts[0]).toMatchObject({ name: "DupShape", sourceFile: "packages/a/one.ts" });
	});
});

describe("the entities rule and the file index", () => {
	// A COLD WORKSPACE IS ONE SENTENCE, NOT A PARSE: the rule must not extract the
	// corpus inside the editor, and it must not answer "no duplicates" either.
	// `warmIndex: false` keeps the test from spawning the background warm.
	it("answers a cold index with one indexNotBuilt message and builds nothing", () => {
		const root = workspace();
		const off = findingsFor(root, "packages/a/one.ts", ruleOptions(root, { indexPath: "off" }));
		expect(off).toHaveLength(1);
		expect(off[0].data.path).toBe("packages/b/two.ts");

		const cold = findingsFor(root, "packages/a/one.ts", ruleOptions(root, { warmIndex: false }));

		expect(cold).toHaveLength(1);
		expect(cold[0].messageId).toBe("indexNotBuilt");
		expect(fs.existsSync(indexPath(root))).toBe(false);
	});

	it("answers the warm index exactly like the index being off", () => {
		const { normalizeOptions } = require("../dist/config.js");
		const { canonFilesOf } = require("../dist/self-registry.js");
		const { extractEntities } = require("../dist/main.js");
		const root = workspace();
		const off = findingsFor(root, "packages/a/one.ts", ruleOptions(root, { indexPath: "off" }));
		// What `pnpm index:warm` does to the section, in-process.
		const config = normalizeOptions(ruleOptions(root, { warmIndex: false }), path.join(root, "packages/a/one.ts"));
		extractEntities(canonFilesOf(config).files, config);
		const warm = findingsFor(root, "packages/a/one.ts", ruleOptions(root, { warmIndex: false }));

		expect(warm).toEqual(off);
		expect(fs.existsSync(indexPath(root))).toBe(true);
	});

	it("reads a foreign index as cold and does not write to it", () => {
		const root = workspace();
		fs.mkdirSync(path.dirname(indexPath(root)), { recursive: true });
		const foreign = '{"v":1,"root":"/some/other/checkout"}\n';
		fs.writeFileSync(indexPath(root), foreign, "utf8");
		forgetIndexes();

		const withForeign = findingsFor(root, "packages/a/one.ts", ruleOptions(root, { warmIndex: false }));

		expect(withForeign).toHaveLength(1);
		expect(withForeign[0].messageId).toBe("indexNotBuilt");
		expect(fs.readFileSync(indexPath(root), "utf8")).toBe(foreign);
	});

	it("keeps linting when the index file is garbage", () => {
		const root = workspace();
		fs.mkdirSync(path.dirname(indexPath(root)), { recursive: true });
		fs.writeFileSync(indexPath(root), "\u0000\u0001 not json\n", "utf8");
		forgetIndexes();

		const findings = findingsFor(root, "packages/a/one.ts", ruleOptions(root, { warmIndex: false }));

		// A garbage file is a cold workspace, not a crash and not a silent pass.
		expect(findings).toHaveLength(1);
		expect(findings[0].messageId).toBe("indexNotBuilt");
	});
});

describe("a held lock", () => {
	// Another process is writing the index: the entities still have to come back
	// (the files are parsed), the failure has to be one warning line, and the index
	// has to be left alone. The lock is held for the real 5 s timeout.
	it("parses the files, warns and writes nothing", () => {
		const root = workspace();
		fs.mkdirSync(path.dirname(indexPath(root)), { recursive: true });
		fs.writeFileSync(`${indexPath(root)}.lock`, String(process.pid), "utf8");
		const warnings: string[] = [];
		const spy = vi.spyOn(console, "warn").mockImplementation((line: unknown) => warnings.push(String(line)));
		try {
			const { entities } = extract(root);

			expect(entities).toHaveLength(2);
			expect(warnings.filter((line) => line.includes("could not write"))).toHaveLength(1);
			expect(fs.existsSync(indexPath(root))).toBe(false);
		} finally {
			spy.mockRestore();
		}
	}, 30000);
});

describe("a compaction the index could not run", () => {
	// The write lands, only the padding it leaves behind is not reclaimed. That is not a
	// failed write: a caller handed every entity back from the index must not be told
	// that it could not write, and the index's own line already names the file.
	const pad = (config: { root: string; index: string }, megabytes = 24) => {
		const { openIndex } = require("@md-code/utils/node/file-index");
		const file = String(config.index);
		fs.mkdirSync(path.dirname(file), { recursive: true });
		const index = openIndex({ root: config.root, file });
		// A header has to be on disk already: the obstacle below blocks a rewrite, and the
		// very first flush of an absent file is one.
		index.section<string>("pad").set("pad", "seed");
		index.flush();
		// A directory where the rewrite's temporary file goes: the way a full disk or a
		// read-only cache blocks it.
		fs.mkdirSync(`${file}.tmp`);
		index.section<string>("pad").set("pad", "x".repeat(megabytes * 1024 * 1024));
		index.flush();
		// In place, so the old line is padding now — the next flush owes a compaction.
		index.section<string>("pad").set("pad", "y");
		index.flush();
	};

	const collect = <T>(run: (warnings: string[]) => T): { result: T; warnings: string[] } => {
		const warnings: string[] = [];
		const spy = vi.spyOn(console, "warn").mockImplementation((line: unknown) => warnings.push(String(line)));
		try {
			return { result: run(warnings), warnings };
		} finally {
			spy.mockRestore();
		}
	};

	// The sentence the product is allowed to print: the file once, the index's own words
	// for the kind of trouble, and nothing that says the records did not land.
	const compactionSentence = (warning: string, file: string) => {
		expect(warning).toContain(`${file}: compaction deferred:`);
		expect(warning).toContain("the file keeps its size");
		expect(warning).not.toContain(`${file} compaction deferred`);
		expect(warning).not.toContain("could not write");
	};

	it("is reported as a deferred compaction, once, not as a failed write", () => {
		const root = workspace();
		pad({ root, index: indexPath(root) });
		forgetIndexes();

		const { result, warnings } = collect(() => extract(root));

		expect(result.entities).toHaveLength(2);
		const deferred = warnings.filter((line) => line.includes("compaction deferred"));
		expect(deferred).toHaveLength(1);
		compactionSentence(deferred[0], indexPath(root));
		expect(warnings.filter((line) => line.includes("could not write"))).toHaveLength(0);
	});

	it("is not printed again by a later run over the same index", () => {
		const root = workspace();
		pad({ root, index: indexPath(root) });
		forgetIndexes();
		expect(collect(() => extract(root)).warnings.filter((line) => line.includes("compaction deferred"))).toHaveLength(
			1,
		);
		// A real change, so the second run parses and writes again, meeting the same padding.
		fs.writeFileSync(path.join(root, "packages/a/one.ts"), SHAPE.replace("gamma: boolean;", "gamma: number;"), "utf8");

		const second = collect(() => extract(root));

		expect(second.warnings.filter((line) => line.includes("compaction deferred"))).toHaveLength(0);
	});

	it("is not silenced by a prune whose flush could not reclaim it either", () => {
		const root = workspace();
		extract(root);
		// Only a record whose file is GONE is pruned, so the run really drops one.
		fs.rmSync(path.join(root, "packages/b/two.ts"));
		pad({ root, index: indexPath(root) });
		forgetIndexes();

		const pruned = pruneFacts(configOf(root), [{ file: "packages/a/one.ts" }]);

		expect(pruned.marked + pruned.dropped).toBeGreaterThan(0);
		compactionSentence(String(pruned.warning), indexPath(root));
	});

	// The two kinds are remembered apart: a lock held by another process says nothing
	// about whether the padding can be reclaimed, so its one sentence must not be the
	// only sentence this process ever prints about the file.
	it("is still reported after a write that failed on a held lock", () => {
		const root = workspace();
		pad({ root, index: indexPath(root) });
		fs.writeFileSync(`${indexPath(root)}.lock`, String(process.pid), "utf8");
		forgetIndexes();
		const held = collect(() => extract(root));
		expect(held.warnings.filter((line) => line.includes("could not write"))).toHaveLength(1);
		fs.rmSync(`${indexPath(root)}.lock`);
		fs.writeFileSync(path.join(root, "packages/a/one.ts"), SHAPE.replace("gamma: boolean;", "gamma: number;"), "utf8");

		const after = collect(() => extract(root));

		const deferred = after.warnings.filter((line) => line.includes("compaction deferred"));
		expect(deferred).toHaveLength(1);
		compactionSentence(deferred[0], indexPath(root));
	}, 30000);
});

describe("a record another tool refreshed", () => {
	// THE RECORD HEADER IS NOT FRESHNESS FOR THIS SECTION. `m`, `s` and `h` sit on the
	// record, and every tool that writes any section of a changed file refreshes them: a
	// section then described bytes that were gone while the header still said `unchanged`.
	// The stat a section was computed from is part of the value now, so this run has to
	// read the file again however fresh the header looks (INDEX-9).
	const EDITED = SHAPE.replace("DupShape", "RenamedShape");
	const oneOf = (root: string): string => path.join(root, "packages/a/one.ts");

	const foreignWrite = (root: string): void => {
		const { openIndexSection, writeSection } = require("@md-code/utils/node/index-cache");
		const file = oneOf(root);
		fs.writeFileSync(file, EDITED, "utf8");
		forgetIndexes();
		const opened = openIndexSection({ root, option: indexPath(root) });
		if (opened === null) throw new Error("no index");
		// What a writer does before it writes: stat the file (that is what moves the
		// header), then store its own section of it.
		opened.handle.status(file);
		writeSection({
			index: opened.handle,
			file: opened.file,
			name: "utils",
			v: 1,
			tool: "another-tool",
			entries: [{ path: file, facts: [] }],
		});
		forgetIndexes();
	};

	// The record of one file, parsed from the index's own lines: a flush can leave a
	// whitespace-only line behind, which is not JSON.
	const sectionOf = (root: string) =>
		fs
			.readFileSync(indexPath(root), "utf8")
			.split("\n")
			.filter((line) => line.trim() !== "")
			.map((line) => JSON.parse(line))
			.filter((record) => record.p === "packages/a/one.ts")[0].x.entities;

	it("re-reads the file whose section is older than its record", () => {
		const root = workspace();
		const cold = extract(root).entities;
		expect(cold.map((one: { name: string }) => one.name)).toEqual(["DupShape", "DupShape"]);
		foreignWrite(root);

		const recovered = extract(root).entities;

		// The entity of that file is the one its new bytes declare, and the other file is
		// untouched.
		expect(recovered.filter((one: { sourceFile: string }) => one.sourceFile === "packages/a/one.ts")).toMatchObject([
			{ name: "RenamedShape" },
		]);
		expect(recovered.filter((one: { sourceFile: string }) => one.sourceFile === "packages/b/two.ts")).toMatchObject([
			{ name: "DupShape" },
		]);
		// Written with the stat it took before the read, which is the one the file has.
		const stat = fs.statSync(oneOf(root));
		expect(sectionOf(root)).toMatchObject({ m: stat.mtimeMs, s: stat.size });
	});

	it("is stale once and fresh after that", () => {
		const root = workspace();
		extract(root);
		foreignWrite(root);
		const recovered = extract(root).entities;
		const before = fs.readFileSync(indexPath(root), "utf8");

		expect(extract(root).entities).toEqual(recovered);
		expect(fs.readFileSync(indexPath(root), "utf8")).toBe(before);
	});
});
