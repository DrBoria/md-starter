import { afterEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { canonNamesOf, parseComponents } = require("../dist/main.js");
const { namesSig, pruneFacts, sectionFor, SECTION_NAMES, SECTION_RECORDS } = require("../dist/index-facts.js");
const { forgetIndexes } = require("@md-code/utils/node/index-cache");
const { openIndex } = require("@md-code/utils/node/file-index");

// What a full run does with the records of files that moved, were renamed or were
// deleted. A record describes one PATH, and this tool owns two sections on it: after
// `canon/Card.tsx` becomes `moved/Card.tsx`, both copies belong to a file that no
// longer exists and only this tool may drop them. Real files, a real index.

const CARD = `import React from "react";

const Card = ({ title, body }: { title: string; body: string }) => (
	<article className="flex flex-col gap-2 rounded border p-4">
		<h3 className="text-lg font-semibold text-gray-900">{title}</h3>
		<p className="text-sm text-gray-600">{body}</p>
	</article>
);

export default Card;
`;

const WRAPPER = `import React from "react";

const Wrapper = ({ children }: { children: React.ReactNode }) => <section className="mx-auto max-w-4xl">{children}</section>;

export default Wrapper;
`;

const roots: string[] = [];

const workspace = (): string => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "cu-prune-"));
	roots.push(root);
	fs.mkdirSync(path.join(root, "canon"), { recursive: true });
	fs.writeFileSync(path.join(root, "canon", "Card.tsx"), CARD);
	fs.writeFileSync(path.join(root, "canon", "Wrapper.tsx"), WRAPPER);

	return root;
};

// A whole process holds one handle per index file, so a test that starts a "new run"
// has to drop it, exactly the way a new process would.
const nextRun = (): void => forgetIndexes();

const INDEX = ".turbo/md-code/file-index.jsonl";

const configOf = (root: string) => ({
	root,
	index: path.join(root, INDEX),
	framework: "react",
	tsconfig: null,
	componentsFolder: ["canon/"],
	exportPath: "reports/component-catalog.json",
	include: [],
	exclude: [],
	thresholds: { error: 0.9, warn: 0.75 },
});

const filesOf = (root: string, rels: string[]) => rels.map((rel) => ({ file: path.join(root, rel), rel }));

const run = (config: { root: string }, files: { file: string; rel: string }[]) => {
	const names = canonNamesOf(files, config);
	const components = parseComponents(files, names, config);

	return { names, components };
};

// How many of the run's files the index answers WITHOUT parsing — pass 1, the names,
// has no canonical-set signature, so it is the counter a moved file must leave alone
// for the files that did not move. Read it before the run: afterwards everything is
// fresh again.
const cachedNames = (config: { root: string }, files: { file: string; rel: string }[]): number => {
	const section = sectionFor(config, { name: SECTION_NAMES, files });

	return section ? section.cached.size : -1;
};

const staleNames = (config: { root: string }, files: { file: string; rel: string }[]): number =>
	files.length - cachedNames(config, files);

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

afterEach(() => {
	forgetIndexes();
	for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true });
});

describe("a component file that moved to another directory", () => {
	it("keeps the other files, writes the new path and drops both sections of the old one", () => {
		const root = workspace();
		const config = configOf(root);
		const cold = run(config, filesOf(root, ["canon/Card.tsx", "canon/Wrapper.tsx"]));
		expect(cold.names.size).toBe(2);
		const untouched = lines(config).find((line) => line.includes(`"p":"canon/Wrapper.tsx"`));
		expect(untouched).toContain(`"${SECTION_RECORDS}"`);
		expect(untouched).toContain(`"${SECTION_NAMES}"`);

		nextRun();
		move(root, "canon/Card.tsx", "moved/Card.tsx");
		const moved = filesOf(root, ["canon/Wrapper.tsx", "moved/Card.tsx"]);

		expect(staleNames(config, moved)).toBe(1);
		const warm = run(config, moved);

		// The same components, the same names; only the moved file was parsed, and the
		// untouched record was not even rewritten.
		expect(warm.components.map((c: { name: string }) => c.name).sort()).toEqual(
			cold.components.map((c: { name: string }) => c.name).sort(),
		);
		expect(cachedNames(config, moved)).toBe(2);
		expect(lines(config).find((line) => line.includes(`"p":"canon/Wrapper.tsx"`))).toBe(untouched);

		const pruned = pruneFacts(config, moved);

		expect(pruned.marked).toBe(1);
		expect(pruned.dropped).toBe(2);
		const old = recordOf(config, "canon/Card.tsx");

		expect(old?.d).toBe(true);
		expect(old?.x).toBeUndefined();
		expect(recordOf(config, "moved/Card.tsx")?.x?.[SECTION_RECORDS]).toBeDefined();
		expect(recordOf(config, "moved/Card.tsx")?.x?.[SECTION_NAMES]).toBeDefined();
	});

	it("leaves the sections of another tool on the tombstone alone", () => {
		const root = workspace();
		const config = configOf(root);
		const files = filesOf(root, ["canon/Card.tsx", "canon/Wrapper.tsx"]);
		run(config, files);
		const index = openIndex({ root, file: String(config.index) });
		index.section("fa").set(path.join(root, "canon/Card.tsx"), { v: 1, tool: "fa", facts: { deps: [] } });
		index.flush();
		nextRun();
		fs.rmSync(path.join(root, "canon/Card.tsx"));
		const kept = filesOf(root, ["canon/Wrapper.tsx"]);

		expect(pruneFacts(config, kept)).toMatchObject({ marked: 1, dropped: 2 });
		expect(recordOf(config, "canon/Card.tsx")?.x?.fa).toBeDefined();
	});
});

describe("a component file renamed inside its directory", () => {
	it("treats it like any other new path", () => {
		const root = workspace();
		const config = configOf(root);
		run(config, filesOf(root, ["canon/Card.tsx", "canon/Wrapper.tsx"]));
		nextRun();
		// The component keeps its name, so the canonical name set — and therefore every
		// other record — stays valid.
		move(root, "canon/Wrapper.tsx", "canon/Shell.tsx");
		const files = filesOf(root, ["canon/Card.tsx", "canon/Shell.tsx"]);

		expect(staleNames(config, files)).toBe(1);
		run(config, files);
		expect(cachedNames(config, files)).toBe(2);
		expect(pruneFacts(config, files)).toMatchObject({ marked: 1, dropped: 2 });
		expect(recordOf(config, "canon/Wrapper.tsx")?.d).toBe(true);
		expect(recordOf(config, "canon/Wrapper.tsx")?.x).toBeUndefined();
		expect(recordOf(config, "canon/Shell.tsx")?.x?.[SECTION_RECORDS]).toBeDefined();
	});
});

describe("a deleted component file", () => {
	it("keeps a record with nothing of this tool's on it", () => {
		const root = workspace();
		const config = configOf(root);
		run(config, filesOf(root, ["canon/Card.tsx", "canon/Wrapper.tsx"]));
		nextRun();
		fs.rmSync(path.join(root, "canon/Wrapper.tsx"));
		const files = filesOf(root, ["canon/Card.tsx"]);

		// The file that is gone cost the run nothing: it is not in the list.
		expect(staleNames(config, files)).toBe(0);
		run(config, files);
		expect(pruneFacts(config, files)).toMatchObject({ marked: 1, dropped: 2 });
		expect(recordOf(config, "canon/Wrapper.tsx")?.d).toBe(true);
		expect(recordOf(config, "canon/Wrapper.tsx")?.x).toBeUndefined();
	});
});

describe("a component file that comes back with identical content", () => {
	it("is parsed again, and the run matches a run with no index at all", () => {
		const root = workspace();
		const config = configOf(root);
		const both = filesOf(root, ["canon/Card.tsx", "canon/Wrapper.tsx"]);
		run(config, both);
		nextRun();
		fs.rmSync(path.join(root, "canon/Wrapper.tsx"));
		const only = filesOf(root, ["canon/Card.tsx"]);
		run(config, only);
		pruneFacts(config, only);
		expect(recordOf(config, "canon/Wrapper.tsx")?.x).toBeUndefined();

		nextRun();
		fs.writeFileSync(path.join(root, "canon", "Wrapper.tsx"), WRAPPER);

		// Conservative on purpose: a file that reappears is parsed, never guessed to be
		// the one the old record described.
		expect(staleNames(config, both)).toBe(1);
		const back = run(config, both);
		const cold = run({ ...config, index: path.join(root, "cold.jsonl") }, both);

		expect(back.components).toEqual(cold.components);
		expect(back.names).toEqual(cold.names);
		expect(recordOf(config, "canon/Wrapper.tsx")?.d).toBeUndefined();
		expect(recordOf(config, "canon/Wrapper.tsx")?.x?.[SECTION_RECORDS]).toBeDefined();
	});
});

describe("the index after ten moves", () => {
	it("does not grow", () => {
		const root = workspace();
		const config = configOf(root);
		run(config, filesOf(root, ["canon/Card.tsx", "canon/Wrapper.tsx"]));
		nextRun();
		let rel = "canon/Card.tsx";
		for (let step = 1; step <= 10; step += 1) {
			const target = `step${step}/Card.tsx`;
			move(root, rel, target);
			rel = target;
			const files = filesOf(root, ["canon/Wrapper.tsx", rel]);
			run(config, files);
			pruneFacts(config, files);
			nextRun();
		}
		const index = openIndex({ root, file: String(config.index) });

		expect(index.stats().records).toBe(2);
		expect(index.tombstones()).toHaveLength(10);
		index.compact();
		const after = openIndex({ root, file: String(config.index) });

		expect(after.tombstones()).toEqual([]);
		expect(after.paths().sort()).toEqual(["canon/Wrapper.tsx", "step10/Card.tsx"]);
		// Nothing of the vanished paths is left: the file weighs what a cold run over the
		// SAME two paths writes.
		const cold = path.join(root, "cold.jsonl");
		nextRun();
		run({ ...config, index: cold }, filesOf(root, ["canon/Wrapper.tsx", rel]));
		// The cold file carries the padding its own rewrites left; compare what the two
		// files would weigh rewritten, not the padding of a first run.
		const coldIndex = openIndex({ root, file: cold });
		coldIndex.compact();

		expect(fs.statSync(String(config.index)).size).toBe(fs.statSync(cold).size);
		expect(after.stats().liveBytes).toBe(fs.statSync(String(config.index)).size);
	});
});
