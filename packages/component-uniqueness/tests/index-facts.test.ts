import { describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { canonNamesOf, parseComponents } = require("../dist/main.js");
const { namesSig, pruneFacts, sectionFor, SECTION_NAMES, SECTION_RECORDS } = require("../dist/index-facts.js");
const { forgetIndexes } = require("@md-code/utils/node/index-cache");
const { rules } = require("../dist/index.js");

const CARD = `import React from "react";

const Card = ({ title, body }: { title: string; body: string }) => (
	<article className="flex flex-col gap-2 rounded border p-4">
		<h3 className="text-lg font-semibold text-gray-900">{title}</h3>
		<p className="text-sm text-gray-600">{body}</p>
		<footer className="flex justify-end gap-2">
			<button className="rounded bg-blue-500 px-4 py-2 text-white">Read more</button>
		</footer>
	</article>
);

export default Card;
`;

const WRAPPER = `import React from "react";

const Wrapper = ({ children }: { children: React.ReactNode }) => <section className="mx-auto max-w-4xl">{children}</section>;

export default Wrapper;
`;

// One canon file, one app file that copies the canon component under another
// name — enough for both the section bookkeeping and the rule path.
const workspace = () => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "cu-index-facts-"));
	fs.mkdirSync(path.join(root, "canon"), { recursive: true });
	fs.mkdirSync(path.join(root, "app"), { recursive: true });
	fs.writeFileSync(path.join(root, "canon", "Card.tsx"), CARD);
	fs.writeFileSync(path.join(root, "canon", "Wrapper.tsx"), WRAPPER);
	fs.writeFileSync(path.join(root, "app", "CardPanel.tsx"), CARD.replaceAll("Card", "CardPanel"));

	return root;
};

const INDEX = ".turbo/md-code/file-index.jsonl";

const configOf = (root: string, extra: Record<string, unknown> = {}) => ({
	root,
	index: path.join(root, INDEX),
	framework: "react",
	tsconfig: null,
	componentsFolder: ["canon/"],
	exportPath: "reports/component-catalog.json",
	include: [],
	exclude: [],
	thresholds: { error: 0.9, warn: 0.75 },
	...extra,
});

const canonFiles = (root: string) => [
	{ file: path.join(root, "canon", "Card.tsx"), rel: "canon/Card.tsx" },
	{ file: path.join(root, "canon", "Wrapper.tsx"), rel: "canon/Wrapper.tsx" },
];

const indexFile = (root: string) => path.join(root, INDEX);
const indexBytes = (root: string) => fs.readFileSync(indexFile(root), "utf8");
const sections = (root: string) => {
	const [, ...lines] = indexBytes(root)
		.trim()
		.split("\n")
		.map((line) => JSON.parse(line));

	return lines.filter((record) => record.x && record.p.startsWith("canon/"));
};

describe("component facts in the shared index", () => {
	it("writes the names and the records, then serves both without parsing", () => {
		const root = workspace();
		const config = configOf(root);

		const names = canonNamesOf(canonFiles(root), config);

		expect([...names].sort()).toEqual(["Card", "Wrapper"]);

		const cold = parseComponents(canonFiles(root), names, config);

		expect(cold.map((c: { name: string }) => c.name).sort()).toEqual(["Card", "Wrapper"]);
		const afterCold = indexBytes(root);

		expect(afterCold).toContain('"component-names"');
		expect(afterCold).toContain('"components"');

		const warm = parseComponents(canonFiles(root), names, config);

		expect(warm).toEqual(cold);
		expect(indexBytes(root)).toBe(afterCold);
	});

	it("keeps the records when only a verdict option changes and drops them when a parser option does", () => {
		const root = workspace();
		const config = configOf(root);
		const files = canonFiles(root);

		canonNamesOf(files, config);
		parseComponents(files, new Set(["Card", "Wrapper"]), config);

		expect(
			sectionFor(config, { name: SECTION_RECORDS, sig: namesSig(new Set(["Card", "Wrapper"])), files }).cached.size,
		).toBe(2);
		// Thresholds and weights decide what the records MEAN; they never change
		// what the parser produces, so they are not part of the cache key.
		expect(
			sectionFor(configOf(root, { thresholds: { error: 0.5, warn: 0.4 }, weights: { tree: 2 } }), {
				name: SECTION_RECORDS,
				sig: namesSig(new Set(["Card", "Wrapper"])),
				files,
			}).cached.size,
		).toBe(2);
		// The framework picks the parser, so it does.
		expect(
			sectionFor(configOf(root, { framework: "angular" }), {
				name: SECTION_RECORDS,
				sig: namesSig(new Set(["Card", "Wrapper"])),
				files,
			}).cached.size,
		).toBe(0);
	});

	it("drops every record when the canonical name set changes", () => {
		const root = workspace();
		const config = configOf(root);
		const files = canonFiles(root);

		canonNamesOf(files, config);
		parseComponents(files, new Set(["Card", "Wrapper"]), config);

		// `usesCanonical` inside every record is resolved against the whole canon
		// name set, so a component added anywhere makes all records stale — the
		// same conservative rule the two-pass temp cache applies.
		const grown = new Set(["Card", "Wrapper", "Newcomer"]);

		expect(sectionFor(config, { name: SECTION_RECORDS, sig: namesSig(grown), files }).cached.size).toBe(0);
		// The names themselves do not depend on the name set — only the records do.
		expect(sectionFor(config, { name: SECTION_NAMES, files }).cached.size).toBe(2);
	});

	it("treats a broken index file as empty and rewrites it", () => {
		const root = workspace();
		const config = configOf(root);

		fs.mkdirSync(path.dirname(indexFile(root)), { recursive: true });
		fs.writeFileSync(indexFile(root), "this is not json\n{{{}\n");

		const names = canonNamesOf(canonFiles(root), config);

		expect([...names].sort()).toEqual(["Card", "Wrapper"]);
		expect(indexBytes(root)).toContain('"component-names"');
		expect(() => JSON.parse(indexBytes(root).split("\n")[1])).not.toThrow();
	});

	it("reads a foreign index as empty and leaves it alone", () => {
		const root = workspace();
		const config = configOf(root);
		const foreign = '{"v":1,"root":"/some/other/checkout"}\n';

		fs.mkdirSync(path.dirname(indexFile(root)), { recursive: true });
		fs.writeFileSync(indexFile(root), foreign);
		forgetIndexes();

		const names = canonNamesOf(canonFiles(root), config);

		expect([...names].sort()).toEqual(["Card", "Wrapper"]);
		expect(indexBytes(root)).toBe(foreign);
	});

	it("does nothing at all when the index is off", () => {
		const root = workspace();
		const config = configOf(root, { index: "off" });

		expect([...canonNamesOf(canonFiles(root), config)].sort()).toEqual(["Card", "Wrapper"]);
		expect(fs.existsSync(indexFile(root))).toBe(false);
	});
});

// The rule path: the same diagnostics must come out whether the canonical facts
// are parsed, freshly indexed or read back warm.
const ruleOptions = (root: string, extra: Record<string, unknown> = {}) => ({
	root,
	componentsFolder: ["canon/"],
	exportPath: "reports/component-catalog.json",
	thresholds: { error: 0.4, warn: 0.2 },
	...extra,
});

const diagnostics = (root: string, fileRel: string, options: Record<string, unknown>) => {
	const messages: { messageId: string; data: Record<string, string> }[] = [];
	const report = (descriptor: { messageId: string; data: Record<string, string> }) => messages.push(descriptor);
	const context = {
		filename: path.join(root, fileRel),
		cwd: root,
		options: [options],
		getFilename: () => path.join(root, fileRel),
		report,
	};
	const visitor = rules["component-uniqueness"].create(context);

	if (visitor["Program:exit"]) visitor["Program:exit"]();

	return messages.map((m) => `${m.messageId}:${JSON.stringify(m.data)}`).sort();
};

describe("the rule reads the same facts from the index", () => {
	const appFile = "app/CardPanel.tsx";

	// A COLD WORKSPACE IS ONE SENTENCE, NOT A PARSE: the rule must not build the
	// missing section inside the editor, and it must not answer "no duplicates"
	// either. `warmIndex: false` keeps the test from spawning the background warm.
	it("answers a cold index with one indexNotBuilt message and builds nothing", () => {
		const root = workspace();
		const off = diagnostics(root, appFile, ruleOptions(root, { indexPath: "off" }));
		const cold = diagnostics(root, appFile, ruleOptions(root, { warmIndex: false }));

		expect(off.length).toBeGreaterThan(0);
		expect(off.join()).toContain("Card");
		expect(cold).toHaveLength(1);
		expect(cold[0].startsWith("indexNotBuilt:")).toBe(true);
		expect(fs.existsSync(indexFile(root))).toBe(false);
	});

	it("answers the warm index exactly like the index being off", () => {
		const { normalizeOptions } = require("../dist/config.js");
		const { canonFilesOf } = require("../dist/self-catalog.js");
		const root = workspace();
		const off = diagnostics(root, appFile, ruleOptions(root, { indexPath: "off" }));
		// What `pnpm index:warm` does to the section, in-process.
		const config = normalizeOptions(ruleOptions(root, { warmIndex: false }), path.join(root, appFile));
		canonNamesOf(canonFilesOf(config), config);
		const warm = diagnostics(root, appFile, ruleOptions(root, { warmIndex: false }));

		expect(warm).toEqual(off);
		expect(fs.existsSync(indexFile(root))).toBe(true);
	});

	it("reads a foreign index as cold instead of failing the lint", () => {
		const root = workspace();
		const foreign = '{"v":1,"root":"/some/other/checkout"}\n';

		fs.mkdirSync(path.dirname(indexFile(root)), { recursive: true });
		fs.writeFileSync(indexFile(root), foreign);
		forgetIndexes();

		const cold = diagnostics(root, appFile, ruleOptions(root, { warmIndex: false }));

		expect(cold).toHaveLength(1);
		expect(cold[0].startsWith("indexNotBuilt:")).toBe(true);
		expect(indexBytes(root)).toBe(foreign);
	});

	it("does not break the lint on a corrupted index", () => {
		const root = workspace();

		fs.mkdirSync(path.dirname(indexFile(root)), { recursive: true });
		fs.writeFileSync(indexFile(root), "\u0000\u0001 not json\n");
		forgetIndexes();

		const cold = diagnostics(root, appFile, ruleOptions(root, { warmIndex: false }));

		expect(cold).toHaveLength(1);
		expect(cold[0].startsWith("indexNotBuilt:")).toBe(true);
	});
});

describe("the canonical name pass under a held lock", () => {
	// Another process is writing the index: the names still have to come back (the
	// files are parsed), the failure has to be one warning, and the index has to be
	// left alone. The lock is held for the real 5 s timeout.
	it("parses every file, warns and writes nothing", () => {
		const root = workspace();
		const config = configOf(root);
		fs.mkdirSync(path.dirname(path.join(root, INDEX)), { recursive: true });
		fs.writeFileSync(path.join(root, `${INDEX}.lock`), String(process.pid), "utf8");
		const warnings: string[] = [];
		const spy = vi.spyOn(console, "warn").mockImplementation((line: string) => warnings.push(String(line)));
		try {
			forgetIndexes();
			const names = canonNamesOf(
				[
					{ file: path.join(root, "canon", "Card.tsx"), rel: "canon/Card.tsx" },
					{ file: path.join(root, "canon", "Wrapper.tsx"), rel: "canon/Wrapper.tsx" },
				],
				config,
			);

			expect([...names].sort()).toEqual(["Card", "Wrapper"]);
			expect(warnings.filter((line) => line.includes("could not write"))).toHaveLength(1);
			expect(fs.existsSync(path.join(root, INDEX))).toBe(false);
		} finally {
			spy.mockRestore();
		}
	}, 30000);
});

describe("a compaction the index could not run", () => {
	// The write lands, only the padding it leaves behind is not reclaimed. That is not a
	// failed write: a caller handed every result back from the index must not be told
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
		const config = configOf(root);
		pad(config);
		forgetIndexes();

		const { result, warnings } = collect(() => canonNamesOf(canonFiles(root), config));

		expect([...result].sort()).toEqual(["Card", "Wrapper"]);
		const deferred = warnings.filter((line) => line.includes("compaction deferred"));
		expect(deferred).toHaveLength(1);
		compactionSentence(deferred[0], String(config.index));
		expect(warnings.filter((line) => line.includes("could not write"))).toHaveLength(0);
	});

	it("is not printed again by a later write over the same index", () => {
		const root = workspace();
		const config = configOf(root);
		const files = canonFiles(root);
		pad(config);
		forgetIndexes();
		const first = collect(() => canonNamesOf(files, config));
		expect(first.warnings.filter((line) => line.includes("compaction deferred"))).toHaveLength(1);
		// A real change, so the second run writes a record again and meets the same padding.
		fs.writeFileSync(path.join(root, "canon", "Card.tsx"), CARD.replace("rounded border", "rounded-2xl border"));

		const second = collect(() => parseComponents(files, new Set(["Card", "Wrapper"]), config));

		expect(second.warnings.filter((line) => line.includes("compaction deferred"))).toHaveLength(0);
	});

	it("is not silenced by a prune whose flush could not reclaim it either", () => {
		const root = workspace();
		const config = configOf(root);
		const files = canonFiles(root);
		canonNamesOf(files, config);
		parseComponents(files, new Set(["Card", "Wrapper"]), config);
		// Only a record whose file is GONE is pruned, so the run really drops one.
		fs.rmSync(path.join(root, "canon", "Wrapper.tsx"));
		pad(config);
		forgetIndexes();

		const pruned = pruneFacts(config, [files[0]]);

		expect(pruned.marked + pruned.dropped).toBeGreaterThan(0);
		compactionSentence(String(pruned.warning), String(config.index));
	});

	// The two kinds are remembered apart: a lock held by another process says nothing
	// about whether the padding can be reclaimed, so its one sentence must not be the
	// only sentence this process ever prints about the file.
	it("is still reported after a write that failed on a held lock", () => {
		const root = workspace();
		const config = configOf(root);
		const files = canonFiles(root);
		pad(config);
		fs.writeFileSync(`${config.index}.lock`, String(process.pid), "utf8");
		forgetIndexes();
		const held = collect(() => canonNamesOf(files, config));
		expect(held.warnings.filter((line) => line.includes("could not write"))).toHaveLength(1);
		fs.rmSync(`${config.index}.lock`);
		fs.writeFileSync(path.join(root, "canon", "Card.tsx"), CARD.replace("rounded border", "rounded-2xl border"));

		const after = collect(() => parseComponents(files, new Set(["Card", "Wrapper"]), config));

		const deferred = after.warnings.filter((line) => line.includes("compaction deferred"));
		expect(deferred).toHaveLength(1);
		compactionSentence(deferred[0], String(config.index));
	}, 30000);
});

describe("a record another tool refreshed", () => {
	// THE RECORD HEADER IS NOT FRESHNESS FOR THIS SECTION. `m`, `s` and `h` sit on the
	// record, and every tool that writes any section of a changed file refreshes them: a
	// section then described bytes that were gone while the header still said `unchanged`.
	// The stat a section was computed from is part of the value now, so this run has to
	// read the file again however fresh the header looks (INDEX-9).
	const EDITED = CARD.replace('className="flex flex-col gap-2 rounded border p-4"', 'className="flex flex-col gap-3 rounded border p-4"');
	const cardOf = (root: string): string => path.join(root, "canon", "Card.tsx");
	const names = ["Card", "Wrapper"];
	const recordOf = (config: { root: string }) =>
		sectionFor(config, { name: SECTION_RECORDS, sig: namesSig(new Set(names)), files: canonFiles(config.root) });
	// The record of one file, from the index's own lines: a flush can leave a
	// whitespace-only line behind, which is not JSON.
	const sectionOf = (root: string) =>
		indexBytes(root)
			.split("\n")
			.filter((line) => line.trim() !== "")
			.map((line) => JSON.parse(line))
			.filter((record) => record.p === "canon/Card.tsx")[0].x[SECTION_RECORDS];

	const foreignWrite = (root: string): void => {
		const { openIndexSection, writeSection } = require("@md-code/utils/node/index-cache");
		const file = cardOf(root);
		fs.writeFileSync(file, EDITED);
		forgetIndexes();
		const opened = openIndexSection({ root, option: indexFile(root) });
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

	it("re-reads the file whose section is older than its record", () => {
		const root = workspace();
		const config = configOf(root);
		canonNamesOf(canonFiles(root), config);
		const cold = parseComponents(canonFiles(root), new Set(names), config);
		expect(recordOf(config).cached.size).toBe(2);
		foreignWrite(root);

		// One of the two records is stale now, however fresh the record's header is.
		expect(recordOf(config).cached.size).toBe(1);

		const recovered = parseComponents(canonFiles(root), new Set(names), config);

		expect(recovered.map((one: { name: string }) => one.name).sort()).toEqual(names);
		expect(recordOf(config).cached.size).toBe(2);
		// The record is the one the new bytes give, and it carries the stat the plan took
		// before the read.
		const stat = fs.statSync(cardOf(root));
		expect(sectionOf(root)).toMatchObject({ m: stat.mtimeMs, s: stat.size });
		expect(JSON.stringify(recovered)).not.toBe(JSON.stringify(cold));
	});

	it("is stale once and fresh after that", () => {
		const root = workspace();
		const config = configOf(root);
		canonNamesOf(canonFiles(root), config);
		parseComponents(canonFiles(root), new Set(names), config);
		foreignWrite(root);
		canonNamesOf(canonFiles(root), config);
		parseComponents(canonFiles(root), new Set(names), config);
		const before = indexBytes(root);

		canonNamesOf(canonFiles(root), config);
		parseComponents(canonFiles(root), new Set(names), config);

		expect(indexBytes(root)).toBe(before);
		expect(recordOf(config).cached.size).toBe(2);
	});
});
