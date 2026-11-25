import { describe, expect, it } from "vitest";
import * as os from "node:os";
import * as path from "node:path";
import { buildArchitecture } from "../main";
import { createTsProject } from "../entities/ast";
import { checkFile } from "../pipeline";
import { ensureCorpus, corpusFiles } from "../../utils-uniqueness/scripts/corpus.mjs";

// PERF REGRESSION — follow-architecture.
//
// Guards the project-wide scan: the checker-costly references/implementations
// facts are only computed when a rule can read them, and the entity index no
// longer spread-copies its buckets. Budgets are loose — they catch an
// algorithmic regression, not CI load.
const N = 100;

const ARCH = {
	aliases: {},
	entities: [{ slug: "fn", name: "fn", infer: [{ kind: { own: { is: { equals: "FunctionDeclaration" } } } }] }],
	nodes: [{ slug: "root", name: "src", children: ["{kebab-case}"] }],
	rules: [{ id: "entity-scope-use", when: { entity: { fn: { length: { gt: 0 } } } }, report: "fn pieces exist" }],
};

describe("perf — follow-architecture scan", () => {
	it("checks a corpus within a generous budget", { timeout: 240_000 }, () => {
		const corpus = ensureCorpus(path.join(os.tmpdir(), "fa-perf-bench"), N);
		const arch = buildArchitecture(ARCH);
		arch.repoRoot = corpus;
		const project = createTsProject({ repoRoot: corpus, aliases: {} });
		const rels = corpusFiles(corpus).map((abs) => path.relative(corpus, abs).split(path.sep).join("/"));
		const dedupe = new Map();

		const started = Date.now();
		let findings = 0;
		for (const rel of rels) findings += checkFile(path.join(corpus, rel), arch, project, rels, dedupe).length;
		const scanMs = Date.now() - started;

		expect(findings).toBeGreaterThan(0);
		expect(scanMs).toBeLessThan(180_000);
	});
});
