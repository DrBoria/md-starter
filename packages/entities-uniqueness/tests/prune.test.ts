import { afterEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { extractEntities } = require("../dist/main.js");
const { pruneFacts, sectionFor, SECTION_NAME } = require("../dist/index-facts.js");
const { forgetIndexes } = require("@md-code/utils/node/index-cache");
const { openIndex } = require("@md-code/utils/node/file-index");

// What a full run does with the records of files that moved, were renamed or were
// deleted. A record describes one PATH: after `packages/a/one.ts` becomes
// `moved/one.ts`, the old line holds the entities of a file that no longer exists,
// and only this tool may drop its own section from it. Real files, a real index.

const SHAPE = ["export interface DupShape {", "  alpha: number;", "  beta: string;", "  gamma: boolean;", "}", ""].join(
	"\n",
);

const roots: string[] = [];

const workspace = (): string => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "eu-prune-"));
	roots.push(root);
	for (const rel of ["packages/a/one.ts", "packages/b/two.ts"]) {
		const abs = path.join(root, rel);
		fs.mkdirSync(path.dirname(abs), { recursive: true });
		fs.writeFileSync(abs, SHAPE, "utf8");
	}

	return root;
};

// A whole process holds one handle per index file, so a test that starts a "new run"
// has to drop it, exactly the way a new process would.
const nextRun = (): void => forgetIndexes();

const INDEX = ".turbo/md-code/file-index.jsonl";

const configOf = (root: string) => ({ root, index: path.join(root, INDEX), tsconfig: null, requireExported: false });

const filesOf = (root: string, rels: string[]) => rels.map((rel) => ({ file: path.join(root, rel), rel }));

// How many of the run's files the index answers WITHOUT parsing. Read it before the
// run: afterwards every record is fresh again.
const cachedCount = (config: { root: string }, files: { file: string; rel: string }[]): number => {
	const section = sectionFor(config, { files });

	return section ? section.cached.size : -1;
};

const staleCount = (config: { root: string }, files: { file: string; rel: string }[]): number =>
	files.length - cachedCount(config, files);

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

const move = (root: string, from: string, to: string): void => {
	const target = path.join(root, to);
	fs.mkdirSync(path.dirname(target), { recursive: true });
	fs.renameSync(path.join(root, from), target);
};

// An entity names the file it was read from in three places, and two identical files
// in different directories cannot share those; the rest of the entity is the same
// object, key for key.
const withoutPath = (entities: { [key: string]: unknown }[]): { [key: string]: unknown }[] =>
	entities
		.map((entity) => {
			const copy = { ...entity };
			delete copy.path;
			delete copy.id;
			delete copy.sourceFile;

			return copy;
		})
		.sort((left, right) => JSON.stringify(left).localeCompare(JSON.stringify(right)));

afterEach(() => {
	forgetIndexes();
	for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true });
});

describe("a source file that moved to another directory", () => {
	it("keeps the other files, writes the new path and drops the facts of the old one", () => {
		const root = workspace();
		const config = configOf(root);
		const cold = extractEntities(filesOf(root, ["packages/a/one.ts", "packages/b/two.ts"]), config);
		expect(cold.length).toBeGreaterThan(0);
		const untouched = lines(config).find((line) => line.includes(`"p":"packages/b/two.ts"`));
		expect(untouched).toContain(`"${SECTION_NAME}"`);

		nextRun();
		move(root, "packages/a/one.ts", "moved/one.ts");
		const files = filesOf(root, ["packages/b/two.ts", "moved/one.ts"]);

		expect(staleCount(config, files)).toBe(1);
		const warm = extractEntities(files, config);

		// The same entities; only the moved file was parsed, and the untouched record
		// was not even rewritten.
		expect(withoutPath(warm)).toEqual(withoutPath(cold));
		expect(cachedCount(config, files)).toBe(2);
		expect(lines(config).find((line) => line.includes(`"p":"packages/b/two.ts"`))).toBe(untouched);

		const pruned = pruneFacts(config, files);

		expect(pruned.marked).toBe(1);
		expect(pruned.dropped).toBe(1);
		const old = recordOf(config, "packages/a/one.ts");

		expect(old?.d).toBe(true);
		expect(old?.x).toBeUndefined();
		expect(recordOf(config, "moved/one.ts")?.x?.[SECTION_NAME]).toBeDefined();
	});

	it("leaves the sections of another tool on the tombstone alone", () => {
		const root = workspace();
		const config = configOf(root);
		const files = filesOf(root, ["packages/a/one.ts", "packages/b/two.ts"]);
		extractEntities(files, config);
		const index = openIndex({ root, file: String(config.index) });
		index.section("fa").set(path.join(root, "packages/a/one.ts"), { v: 1, tool: "fa", facts: { deps: [] } });
		index.flush();
		nextRun();
		fs.rmSync(path.join(root, "packages/a/one.ts"));
		const kept = filesOf(root, ["packages/b/two.ts"]);

		expect(pruneFacts(config, kept)).toMatchObject({ marked: 1, dropped: 1 });
		expect(recordOf(config, "packages/a/one.ts")?.x?.fa).toBeDefined();
	});
});

describe("a source file renamed inside its directory", () => {
	it("treats it like any other new path", () => {
		const root = workspace();
		const config = configOf(root);
		extractEntities(filesOf(root, ["packages/a/one.ts", "packages/b/two.ts"]), config);
		nextRun();
		move(root, "packages/a/one.ts", "packages/a/first.ts");
		const files = filesOf(root, ["packages/a/first.ts", "packages/b/two.ts"]);

		expect(staleCount(config, files)).toBe(1);
		extractEntities(files, config);
		expect(cachedCount(config, files)).toBe(2);
		expect(pruneFacts(config, files)).toMatchObject({ marked: 1, dropped: 1 });
		expect(recordOf(config, "packages/a/one.ts")?.d).toBe(true);
		expect(recordOf(config, "packages/a/one.ts")?.x).toBeUndefined();
		expect(recordOf(config, "packages/a/first.ts")?.x?.[SECTION_NAME]).toBeDefined();
	});
});

describe("a deleted source file", () => {
	it("keeps a record with nothing of this tool's on it", () => {
		const root = workspace();
		const config = configOf(root);
		extractEntities(filesOf(root, ["packages/a/one.ts", "packages/b/two.ts"]), config);
		nextRun();
		fs.rmSync(path.join(root, "packages/b/two.ts"));
		const files = filesOf(root, ["packages/a/one.ts"]);

		// The file that is gone is not in the list, so the run pays nothing for it.
		expect(staleCount(config, files)).toBe(0);
		extractEntities(files, config);
		expect(pruneFacts(config, files)).toMatchObject({ marked: 1, dropped: 1 });
		expect(recordOf(config, "packages/b/two.ts")?.d).toBe(true);
		expect(recordOf(config, "packages/b/two.ts")?.x).toBeUndefined();
	});
});

describe("a source file that comes back with identical content", () => {
	it("is parsed again, and the run matches a run with no index at all", () => {
		const root = workspace();
		const config = configOf(root);
		const both = filesOf(root, ["packages/a/one.ts", "packages/b/two.ts"]);
		extractEntities(both, config);
		nextRun();
		fs.rmSync(path.join(root, "packages/b/two.ts"));
		const only = filesOf(root, ["packages/a/one.ts"]);
		extractEntities(only, config);
		pruneFacts(config, only);
		expect(recordOf(config, "packages/b/two.ts")?.x).toBeUndefined();

		nextRun();
		fs.writeFileSync(path.join(root, "packages/b/two.ts"), SHAPE, "utf8");

		// Conservative on purpose: a file that reappears is parsed, never guessed to be
		// the one the old record described.
		expect(staleCount(config, both)).toBe(1);
		const back = extractEntities(both, config);
		const cold = extractEntities(both, { ...config, index: path.join(root, "cold.jsonl") });

		expect(back).toEqual(cold);
		expect(recordOf(config, "packages/b/two.ts")?.d).toBeUndefined();
		expect(recordOf(config, "packages/b/two.ts")?.x?.[SECTION_NAME]).toBeDefined();
	});
});

describe("the index after ten moves", () => {
	it("does not grow", () => {
		const root = workspace();
		const config = configOf(root);
		extractEntities(filesOf(root, ["packages/a/one.ts", "packages/b/two.ts"]), config);
		nextRun();
		let rel = "packages/a/one.ts";
		for (let step = 1; step <= 10; step += 1) {
			const target = `step${step}/one.ts`;
			move(root, rel, target);
			rel = target;
			const files = filesOf(root, ["packages/b/two.ts", rel]);
			extractEntities(files, config);
			pruneFacts(config, files);
			nextRun();
		}
		const index = openIndex({ root, file: String(config.index) });

		expect(index.stats().records).toBe(2);
		expect(index.tombstones()).toHaveLength(10);
		index.compact();
		const after = openIndex({ root, file: String(config.index) });

		expect(after.tombstones()).toEqual([]);
		expect(after.paths().sort()).toEqual(["packages/b/two.ts", "step10/one.ts"]);
		// Nothing of the vanished paths is left: the file weighs what a cold run over the
		// SAME two paths writes once its own padding is rewritten away.
		const cold = path.join(root, "cold.jsonl");
		nextRun();
		extractEntities(filesOf(root, ["packages/b/two.ts", rel]), { ...config, index: cold });
		openIndex({ root, file: cold }).compact();

		expect(fs.statSync(String(config.index)).size).toBe(fs.statSync(cold).size);
		expect(after.stats().liveBytes).toBe(fs.statSync(String(config.index)).size);
	});
});
