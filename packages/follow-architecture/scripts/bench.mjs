#!/usr/bin/env node
// FOLLOW-ARCHITECTURE BENCHMARK.
//
// Full scan: the real per-file pipeline (`checkFile`) over every synthetic file,
// with a minimal architecture that declares entities and names the project-wide
// `entity` scope in a rule — so the project classify index runs, which is the
// path that used to take 36 min / 9.8 GB on 1748 files.
// Per-save: re-check ONE file on the warm project (its candidates are already in
// the depth cache). Median of 5.
//
//   node scripts/bench.mjs --phase before --sizes 200,800

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { ensureCorpus, corpusFiles } from "../../utils-uniqueness/scripts/corpus.mjs";
import { parseBenchArgs, orchestrate, measureScan, medianOf, emitWorkerResult } from "../../utils-uniqueness/scripts/bench-lib.mjs";

const require = createRequire(import.meta.url);
const benchFile = fileURLToPath(import.meta.url);
const args = parseBenchArgs(process.argv.slice(2));

const ARCH = {
	aliases: {},
	entities: [
		{ slug: "fn", name: "fn", infer: [{ kind: { own: { is: { equals: "FunctionDeclaration" } } } }] },
		{ slug: "component", name: "component", infer: [{ framework: { component: { equals: true } } }] },
	],
	nodes: [{ slug: "root", name: "src", children: ["{kebab-case}"] }],
	// A rule that names the `entity` scope: this is what turns the project-wide
	// classify pass on (the heavy path).
	rules: [{ id: "entity-scope-use", when: { entity: { fn: { length: { gt: 0 } } } }, report: "fn pieces exist" }],
};

const scan = async (corpus) => {
	const { buildArchitecture } = require("../dist/main.js");
	const { createTsProject } = require("../dist/entities/ast/index.js");
	const { checkFile } = require("../dist/pipeline.js");
	const arch = buildArchitecture(ARCH);
	arch.repoRoot = corpus;
	const project = createTsProject({ repoRoot: corpus, aliases: {} });
	const rels = corpusFiles(corpus).map((abs) => path.relative(corpus, abs).split(path.sep).join("/"));
	const dedupe = new Map();

	const full = await measureScan(() => {
		let findings = 0;
		for (const rel of rels) findings += checkFile(path.join(corpus, rel), arch, project, rels, dedupe).length;
		return findings;
	});

	// Per-save: the last file, re-checked on the warm project (depth cache warm).
	const one = path.join(corpus, rels[rels.length - 1] || "src/gen/f0.tsx");
	const saveMs = await medianOf(5, () => {
		checkFile(one, arch, project, rels, dedupe);
	});

	return { wallMs: full.wallMs, peakRssMB: full.peakRssMB, findings: full.findings, saveMs };
};

if (args.worker) {
	const corpus = ensureCorpus(path.join(os.tmpdir(), "md-bench-corpus"), args.size);
	const result = await scan(corpus);
	emitWorkerResult(result);
} else {
	orchestrate({ pkg: "follow-architecture", benchFile, args });
}
