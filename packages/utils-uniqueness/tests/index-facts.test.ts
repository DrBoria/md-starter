import { describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { factsFor, pruneFacts, SECTION_NAME, SECTION_VERSION } = require("../dist/index-facts.js");
const { forgetIndexes } = require("@md-code/utils/node/index-cache");

// The file index is a facts cache, never a source of truth: every failure mode has
// to end with the caller parsing the file the way it did before the index existed.
// These tests pin that contract from the product side — the shared module's own
// tests cover the section protocol.
const source = `
const helper = (value: number) => value + 1;

export const twice = (value: number): number => helper(value) * 2;

export async function load(id: string) {
	const one = await fetch(id);

	return twice(one.status);
}
`;

const workspace = () => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "uu-index-facts-"));
	fs.mkdirSync(path.join(root, "src"), { recursive: true });
	fs.writeFileSync(path.join(root, "src", "a.ts"), source);
	fs.writeFileSync(path.join(root, "src", "b.ts"), source.replace("twice", "thrice"));

	return root;
};

const configOf = (root: string, extra: { [key: string]: unknown } = {}) => ({
	root,
	index: path.join(root, ".turbo", "md-code", "file-index.jsonl"),
	tsconfig: null,
	thresholds: { error: 0.9, warning: 0.75 },
	weights: { signature: 1 },
	parts: false,
	...extra,
});

const entries = [
	{ file: "src/a.ts", rel: "src/a.ts" },
	{ file: "src/b.ts", rel: "src/b.ts" },
];

const indexBytes = (config: { index: string }) => {
	const file = String(config.index);

	return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
};

describe("factsFor", () => {
	it("parses and writes on the first run, then answers from the index", () => {
		const config = configOf(workspace());

		const cold = factsFor(entries, config);
		const warm = factsFor(entries, config);

		expect(cold.written).toBe(2);
		expect(cold.bytes).toBeGreaterThan(0);
		expect(warm.written).toBe(0);
		expect(warm.bytes).toBe(0);
		// Same facts, key for key: a warm run builds the same candidates.
		expect(warm.descriptors).toEqual(cold.descriptors);
		expect(Array.from(warm.descriptors.keys())).toEqual(["src/a.ts", "src/b.ts"]);
		expect(indexBytes(config)).toContain(`"${SECTION_NAME}"`);
	});

	it("leaves the index untouched when nothing changed", () => {
		const config = configOf(workspace());

		factsFor(entries, config);
		const before = indexBytes(config);
		const warm = factsFor(entries, config);

		expect(warm.written).toBe(0);
		expect(indexBytes(config)).toBe(before);
	});

	it("does not invalidate facts when an option that only changes verdicts changes", () => {
		const config = configOf(workspace());

		factsFor(entries, config);
		const before = indexBytes(config);
		const after = factsFor(
			entries,
			configOf(config.root, {
				thresholds: { error: 0.5, warning: 0.4 },
				weights: { signature: 3, structure: 0 },
				parts: true,
			}),
		);

		expect(after.written).toBe(0);
		expect(indexBytes(config)).toBe(before);
		expect(after.descriptors.size).toBe(2);
	});

	it("rebuilds every record when an option that changes the facts changes", () => {
		const config = configOf(workspace());

		factsFor(entries, config);
		const before = indexBytes(config);
		const after = factsFor(entries, { ...config, tsconfig: path.join(config.root, "tsconfig.json") });

		expect(after.written).toBe(2);
		expect(indexBytes(config)).not.toBe(before);
		// Back to the old fingerprint: the records it wrote are stale again.
		const again = factsFor(entries, config);

		expect(again.written).toBe(2);
		expect(again.descriptors).toEqual(after.descriptors);
	});

	it("falls back to parsing a corrupted index and rewrites it", () => {
		const config = configOf(workspace());
		fs.mkdirSync(path.dirname(String(config.index)), { recursive: true });
		fs.writeFileSync(String(config.index), "this is not json\n{{{}\n");

		const batch = factsFor(entries, config);

		expect(batch.written).toBe(2);
		expect(batch.failures.size).toBe(0);
		const written = indexBytes(config) ?? "";

		for (const line of written.split("\n").filter((one) => one.trim() !== "")) {
			expect(() => JSON.parse(line)).not.toThrow();
		}
		expect(written).toContain(`"${SECTION_NAME}"`);
		expect(batch.descriptors.size).toBe(2);
	});

	it("ignores records written by another schema version or another tool build", () => {
		const config = configOf(workspace());

		factsFor(entries, config);
		const valid = indexBytes(config) ?? "";
		const bumped = valid.replaceAll(
			`"${SECTION_NAME}":{"v":${SECTION_VERSION}`,
			`"${SECTION_NAME}":{"v":${SECTION_VERSION + 1}`,
		);
		const retooled = valid.replaceAll(/"tool":"[^"]*"/g, '"tool":"some-other-build"');

		expect(bumped).not.toBe(valid);
		expect(retooled).not.toBe(valid);
		// The index a process holds is the one it opened: a later run re-reads the
		// file, so the test forgets the open handle the way a new process would.
		const { forgetIndexes } = require("@md-code/utils/node/index-cache");

		fs.writeFileSync(String(config.index), bumped);
		forgetIndexes();
		expect(factsFor(entries, config).written).toBe(2);
		fs.writeFileSync(String(config.index), retooled);
		forgetIndexes();
		expect(factsFor(entries, config).written).toBe(2);
	});

	it("stays off a foreign index instead of rewriting it", () => {
		const config = configOf(workspace());
		const foreign = `{"v":1,"root":"/some/other/checkout"}\n{"p":"src/a.ts","m":1,"s":1,"h":"abc","x":{}}\n`;
		fs.mkdirSync(path.dirname(String(config.index)), { recursive: true });
		fs.writeFileSync(String(config.index), foreign);

		const batch = factsFor(entries, config);

		// `null` is the cold path: the caller parses the files itself.
		expect(batch).toBeNull();
		expect(indexBytes(config)).toBe(foreign);
	});

	it("returns null when the index is turned off and creates no file", () => {
		const config = configOf(workspace(), { index: "off" });

		expect(factsFor(entries, config)).toBeNull();
		expect(indexBytes(config)).toBeNull();
	});
});

const rule = require("../dist/index.js").rules["utils-uniqueness"];

// The rule path repeats the CLI's catalog work in its own process: it refreshes
// the catalog, then judges the live buffer against it. With the index on, the
// catalog comes from the shared records; with `index: "off"`, from the temp-file
// cache. The diagnostics must be the same either way.
const workbench = () => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "uu-rule-index-"));
	const body = (name: string) => `export const ${name} = (amount: number, currency = "USD"): string => {
	const sign = amount < 0 ? "-" : "";
	const abs = Math.abs(amount);
	const rounded = Math.round(abs * 100) / 100;
	return \`\${sign}$$\${rounded.toFixed(2)} \${currency}\`;
};
`;
	fs.mkdirSync(path.join(root, "canon"), { recursive: true });
	fs.mkdirSync(path.join(root, "app"), { recursive: true });
	fs.writeFileSync(path.join(root, "canon", "numbers.ts"), body("formatMoney"));
	fs.writeFileSync(path.join(root, "app", "money.ts"), body("money"));

	return root;
};

const diagnostics = (root: string, fileRel: string, options: { [key: string]: unknown }) => {
	const filename = path.join(root, fileRel);
	const messages: { message: string }[] = [];
	rule
		.create({
			filename,
			cwd: root,
			options: [options],
			getFilename: () => filename,
			report: (desc: { message: string }) => messages.push(desc),
		})
		["Program:exit"]();

	// A `messageId` report carries no rendered text: render it from the rule's own
	// message table, the way ESLint would.
	return messages
		.map((one) => one.message ?? rule.meta.messages[one.messageId])
		.filter((one) => typeof one === "string")
		.sort();
};

const ruleOptions = (root: string, extra: { [key: string]: unknown } = {}) => ({
	root,
	utilsFolder: ["canon"],
	exportPath: "reports/utils-catalog.json",
	thresholds: { error: 0.7, warn: 0.6 },
	...extra,
});

describe("the rule path reads the same catalog from the index", () => {
	// A COLD WORKSPACE IS ONE SENTENCE, NOT A PARSE. The rule must not build the
	// section it is missing (that is a minute of work inside the editor), and it must
	// not answer "no duplicates" either — an empty answer reads exactly like a clean
	// file. `warmIndex: false` keeps the test from spawning the background warm.
	it("answers a cold index with one indexNotBuilt message and builds nothing", () => {
		const root = workbench();
		const index = path.join(root, ".turbo", "md-code", "file-index.jsonl");

		const withoutIndex = diagnostics(root, "app/money.ts", ruleOptions(root, { indexPath: "off" }));
		const cold = diagnostics(root, "app/money.ts", ruleOptions(root, { indexPath: index, warmIndex: false }));

		expect(withoutIndex.length).toBeGreaterThan(0);
		expect(withoutIndex.join("\n")).toContain("formatMoney");
		expect(cold).toHaveLength(1);
		expect(cold[0]).toContain("index is not built");
		expect(cold[0]).toContain("pnpm index:warm");
		expect(fs.existsSync(index)).toBe(false);
	});

	it("answers the warm index exactly like the index being off", () => {
		const root = workbench();
		const index = path.join(root, ".turbo", "md-code", "file-index.jsonl");
		const options = ruleOptions(root, { indexPath: index, warmIndex: false });

		const withoutIndex = diagnostics(root, "app/money.ts", ruleOptions(root, { indexPath: "off" }));
		const cold = diagnostics(root, "app/money.ts", options);
		// What the warm does to the section, in-process: parse the canon files once.
		const { normalizeOptions } = require("../dist/config.js");
		const config = normalizeOptions(options, path.join(root, "app", "money.ts"));
		factsFor([{ file: path.join(root, "canon", "numbers.ts"), rel: "canon/numbers.ts" }], config);
		const warm = diagnostics(root, "app/money.ts", options);

		expect(cold).toHaveLength(1);
		expect(warm).toEqual(withoutIndex);
		expect(fs.existsSync(index)).toBe(true);
	});

	it("reads a foreign index as cold instead of failing the lint", () => {
		const root = workbench();
		const index = path.join(root, ".turbo", "md-code", "file-index.jsonl");
		fs.mkdirSync(path.dirname(index), { recursive: true });
		fs.writeFileSync(index, `{"v":1,"root":"/some/other/checkout"}\n`);
		const before = fs.readFileSync(index, "utf8");

		const foreign = diagnostics(root, "app/money.ts", ruleOptions(root, { indexPath: index, warmIndex: false }));

		expect(foreign).toHaveLength(1);
		expect(foreign[0]).toContain("index is not built");
		expect(fs.readFileSync(index, "utf8")).toBe(before);
	});
});

describe("section contract", () => {
	it("stores one section per file with a version and a tool fingerprint", () => {
		const config = configOf(workspace());

		factsFor(entries, config);

		const records = (indexBytes(config) ?? "")
			.split("\n")
			.filter((line) => line.trim() !== "")
			.map((line) => JSON.parse(line))
			.filter((record) => record.p !== undefined);

		expect(records).toHaveLength(2);
		for (const record of records) {
			const section = record.x[SECTION_NAME];

			expect(section.v).toBe(SECTION_VERSION);
			expect(typeof section.tool).toBe("string");
			expect(Array.isArray(section.facts)).toBe(true);
			// The one field that is not a fact: the function's own text is dropped.
			expect(JSON.stringify(section.facts)).not.toContain("rawText");
		}
	});
});

describe("factsFor under a held lock", () => {
	// Another process is writing the index: the facts must still come back (the
	// file is parsed) and the failure must be one warning, not a crash — and the
	// index must be left alone. The lock is held for the real 5 s timeout.
	it("parses every file, warns once and writes nothing", () => {
		const config = configOf(workspace());
		fs.mkdirSync(path.dirname(String(config.index)), { recursive: true });
		fs.writeFileSync(`${config.index}.lock`, String(process.pid), "utf8");

		const batch = factsFor(entries, config);

		expect(batch).not.toBeNull();
		expect(batch.warning).toContain("could not write");
		expect(batch.warning).toContain("results are unaffected");
		expect(batch.descriptors.get("src/a.ts")).toHaveLength(3);
		expect(indexBytes(config)).toBeNull();
	}, 30000);
});

describe("a compaction the index could not run", () => {
	// The write lands, only the padding it leaves behind is not reclaimed. That is a
	// different sentence from a write that did not land, and the index's own line for it
	// carries the file and the words "compaction deferred" already: the product must not
	// wrap it in "could not write <file>" and print the path twice.
	const pad = (config: { root: string; index: string }, megabytes = 24) => {
		const { openIndex } = require("@md-code/utils/node/file-index");
		const file = String(config.index);
		fs.mkdirSync(path.dirname(file), { recursive: true });
		const index = openIndex({ root: config.root, file });
		// A header has to be on disk already: the obstacle below blocks a rewrite, and the
		// very first flush of an absent file is one.
		index.section<string>("pad").set("pad", "seed");
		index.flush();
		// The rewrite that would reclaim the padding cannot run: a directory where its
		// temporary file goes, the way a full disk or a read-only cache blocks it.
		fs.mkdirSync(`${file}.tmp`);
		index.section<string>("pad").set("pad", "x".repeat(megabytes * 1024 * 1024));
		index.flush();
		// In place, so the old line is padding now — the next flush owes a compaction.
		index.section<string>("pad").set("pad", "y");
		index.flush();
	};

	// The sentence the product is allowed to print: the file once, the index's own words
	// for the kind of trouble, and nothing that says the records did not land.
	const compactionSentence = (warning: string | null, file: string) => {
		expect(warning).toContain(`${file}: compaction deferred:`);
		expect(warning).toContain("the file keeps its size");
		expect(warning).not.toContain(`${file} compaction deferred`);
		expect(warning).not.toContain("could not write");
	};

	it("is reported as a deferred compaction, once, not as a failed write", () => {
		const config = configOf(workspace());
		pad(config);

		const batch = factsFor(entries, config);

		expect(batch.descriptors.get("src/a.ts")).toHaveLength(3);
		compactionSentence(batch.warning, String(config.index));
	});

	it("is not printed again by a later run over the same index", () => {
		const config = configOf(workspace());
		pad(config);
		expect(factsFor(entries, config).warning).toContain("compaction deferred");
		// A real change, so the second run writes again and meets the same padding.
		fs.writeFileSync(path.join(String(config.root), "src", "a.ts"), source.replace("twice", "twiceMore"));

		expect(factsFor(entries, config).warning).toBeNull();
	});

	it("is not silenced by a prune whose flush could not reclaim it either", () => {
		const config = configOf(workspace());
		factsFor(entries, config);
		// Only a record whose file is GONE is pruned, so the run really drops one.
		fs.rmSync(path.join(String(config.root), "src", "b.ts"));
		pad(config);

		const pruned = pruneFacts(config, [{ file: "src/a.ts" }]);

		expect(pruned.marked + pruned.dropped).toBeGreaterThan(0);
		compactionSentence(pruned.warning, String(config.index));
	});

	// The two kinds are remembered apart: a lock held by another process says nothing
	// about whether the padding can be reclaimed, so its one sentence must not be the
	// only sentence this process ever prints about the file.
	it("is still reported after a write that failed on a held lock", () => {
		const config = configOf(workspace());
		pad(config);
		fs.writeFileSync(`${config.index}.lock`, String(process.pid), "utf8");
		const held = factsFor(entries, config);
		expect(held.warning).toContain("could not write");
		fs.rmSync(`${config.index}.lock`);
		fs.writeFileSync(path.join(String(config.root), "src", "a.ts"), source.replace("twice", "twiceMore"));

		const after = factsFor(entries, config);

		expect(after.warning).toContain("compaction deferred");
		expect(after.warning).not.toContain("could not write");
	}, 30000);
});

describe("a record another tool refreshed", () => {
	// THE RECORD HEADER IS NOT FRESHNESS FOR THIS SECTION. `m`, `s` and `h` sit on the
	// record, and every tool that writes any section of a changed file refreshes them: a
	// section then described bytes that were gone while the header still said `unchanged`.
	// The stat a section was computed from is part of the value now, so this run has to
	// read the file again however fresh the header looks (INDEX-9).
	const foreignWrite = (config: { root: string; index: string }): void => {
		const { openIndexSection, writeSection } = require("@md-code/utils/node/index-cache");
		const file = path.join(String(config.root), "src", "a.ts");
		fs.writeFileSync(file, source.replace("twice", "twiceAgain"));
		forgetIndexes();
		const opened = openIndexSection({ root: config.root, option: config.index });
		if (opened === null) throw new Error("no index");
		// What a writer does before it writes: stat the file (that is what moves the
		// header), then store its own section of it.
		opened.handle.status(file);
		writeSection({
			index: opened.handle,
			file: opened.file,
			name: "entities",
			v: 1,
			tool: "another-tool",
			entries: [{ path: file, facts: [] }],
		});
		forgetIndexes();
	};

	const sectionOf = (config: { root: string; index: string }, rel: string) => {
		const line = (indexBytes(config) ?? "")
			.split("\n")
			.filter((one) => one.trim() !== "" && JSON.parse(one).p === rel)
			.join("");

		return JSON.parse(line).x[SECTION_NAME];
	};

	// The facts of one file, with the workspace's own path blanked: two workspaces hold
	// the same code at different paths.
	const shapeOf = (value: unknown, root: string): unknown => JSON.parse(JSON.stringify(value).replaceAll(root, "<root>"));

	it("re-reads the file whose section is older than its record", () => {
		const config = configOf(workspace());
		const cold = factsFor(entries, config);
		foreignWrite(config);

		const recovered = factsFor(entries, config);

		expect(recovered.written).toBe(1);
		expect(recovered.bytes).toBeGreaterThan(0);
		// The facts are the ones the new bytes give, not the ones it had before.
		expect(recovered.descriptors.get("src/a.ts")).not.toEqual(cold.descriptors.get("src/a.ts"));
		const plain = configOf(workspace());
		fs.writeFileSync(path.join(String(plain.root), "src", "a.ts"), source.replace("twice", "twiceAgain"));
		expect(shapeOf(recovered.descriptors.get("src/a.ts"), String(config.root))).toEqual(
			shapeOf(factsFor(entries, plain).descriptors.get("src/a.ts"), String(plain.root)),
		);
		// Written with the stat it took before the read, which is the one the file has.
		const stat = fs.statSync(path.join(String(config.root), "src", "a.ts"));
		expect(sectionOf(config, "src/a.ts")).toMatchObject({ m: stat.mtimeMs, s: stat.size });
	});

	it("is stale once and fresh after that", () => {
		const config = configOf(workspace());
		factsFor(entries, config);
		foreignWrite(config);
		factsFor(entries, config);
		const before = indexBytes(config);

		const quiet = factsFor(entries, config);

		expect(quiet.written).toBe(0);
		expect(quiet.bytes).toBe(0);
		expect(indexBytes(config)).toBe(before);
	});
});
