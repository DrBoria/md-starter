import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it, expect, beforeAll, afterAll } from "vitest";

import { buildArchitecture } from "../../main";
import { similarNodes } from "../../nodes/similar";
import { createTsProject } from "../../entities/ast";
import { openRun, endRun } from "../../scan-run";
import { projectEntityIndex, projectEntitiesByFile } from "../../code-entities/project";

// The folder question ("what does this folder LOOK like?") has two sources: the
// folder is parsed file by file, or the project-wide index is read — it has
// already classified every file of the run. The index is a cache of the SAME
// answer, so both ways must produce the identical set per folder: a divergence
// would silently change which lookalike a folder is offered.
const FILES = {
	"src/logger/a.ts": `export const LoggerModel = { level: "info" };`,
	"src/logger/b.ts": `export function appendLine(line: string): void {}`,
	"src/mixed/m.ts": `export const MixedModel = { level: "warn" };`,
	"src/helpers/h.ts": `export function twice(n: number): number { return n * 2; }`,
	"src/helpers/i.ts": `export const twiceMore = (n: number): number => n * 3;`,
};

const ENTITYS = [
	{ slug: "storeModel", infer: [{ kind: { own: { is: { equals: "VariableDeclaration" } } } }] },
	{ slug: "fn", infer: [{ kind: { own: { is: { equals: "FunctionDeclaration" } } } }] },
];

// A feature is made of a store model and a function; a folder holding one of the
// two is offered it as a lookalike.
const NODES = {
	feature: { slug: "feature", name: "{kebab-case}", children: [{ node: "feature-store" }, { node: "feature-fn" }] },
	"feature-store": { slug: "feature-store", name: "store.ts", parent: "feature", entity: "storeModel" },
	"feature-fn": { slug: "feature-fn", name: "fn.ts", parent: "feature", entity: "fn" },
};

describe("similarity: the index answers the folder question", () => {
	let root: string;
	let arch: ReturnType<typeof buildArchitecture>;
	let project: ReturnType<typeof createTsProject>;
	let repoFiles: string[];

	const ctxWith = (files: Map<string, string[]>) => ({ project, repoRoot: root, repoFiles, cache: { files } });

	beforeAll(() => {
		root = fs.mkdtempSync(path.join(os.tmpdir(), "fa-similar-index-"));
		for (const [rel, text] of Object.entries(FILES)) {
			const abs = path.join(root, rel);
			fs.mkdirSync(path.dirname(abs), { recursive: true });
			fs.writeFileSync(abs, text);
		}
		arch = buildArchitecture({ nodes: NODES, entities: ENTITYS });
		arch.repoRoot = root;
		repoFiles = Object.keys(FILES);
		project = createTsProject({ repoRoot: root, files: repoFiles.map((f) => path.join(root, f)) });
	});

	afterAll(() => {
		endRun();
		fs.rmSync(root, { recursive: true, force: true });
	});

	it("reads the same folder twice: parsed, then from the project index", () => {
		const folders = ["src/logger", "src/mixed", "src/helpers"];

		// No run is open, so there is no index yet: every file is parsed here.
		const parsed = folders.map((folder) => similarNodes(arch, folder, ctxWith(new Map()), 0.6));
		expect(parsed.some((hits) => hits.length > 0)).toBe(true);

		openRun({ repoRoot: root, arch, absFiles: repoFiles.map((f) => path.join(root, f)) });
		const index = projectEntityIndex(arch, repoFiles);
		expect([...index.entitiesByFile.keys()].sort()).toEqual([...repoFiles].sort());
		expect(index.entitiesByFile.get("src/mixed/m.ts")).toEqual(new Set(["storeModel"]));

		// A fresh cache: the folder is answered from the index, not re-parsed.
		const indexed = folders.map((folder) => similarNodes(arch, folder, ctxWith(new Map()), 0.6));

		expect(indexed).toEqual(parsed);
		expect(projectEntitiesByFile()?.get("src/helpers/h.ts")).toEqual(new Set(["fn"]));
	});

	it("answers a file the index skipped by reading it", () => {
		const cache = new Map<string, string[]>();
		// A file that never entered the project list is not in the index; the
		// folder answer still has to come from the file itself.
		const ctx = { ...ctxWith(cache), repoFiles: [...repoFiles, "src/mixed/missing.ts"] };
		fs.writeFileSync(path.join(root, "src/mixed/missing.ts"), `export function late(): void {}`);

		const hits = similarNodes(arch, "src/mixed", ctx, 0.6);

		expect(hits.some((h) => h.slug === "feature")).toBe(true);
	});
});
