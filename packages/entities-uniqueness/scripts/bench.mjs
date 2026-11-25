#!/usr/bin/env node
// ENTITIES-UNIQUENESS BENCHMARK.
//
// Full scan: `run(config)` over the synthetic corpus (all pairs, both the old
// signal pipeline and the facts/candidates pass).
// Per-save: extract the FIRST file live, then match its entities against the
// whole catalog (`matchEntityAgainst`) — the exact work the ESLint rule does on
// save. One warm catalog, repeated; the median is reported.
//
//   node scripts/bench.mjs --phase before --sizes 200,800
//   node scripts/bench.mjs --phase after  --sizes 200,800

import path from "node:path";
import * as os from "node:os";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { ensureCorpus } from "../../utils-uniqueness/scripts/corpus.mjs";
import { parseBenchArgs, orchestrate, measureScan, medianOf, emitWorkerResult } from "../../utils-uniqueness/scripts/bench-lib.mjs";

const require = createRequire(import.meta.url);
const benchFile = fileURLToPath(import.meta.url);
const args = parseBenchArgs(process.argv.slice(2));

const baseConfig = (root) => ({
	root,
	roots: ["src/gen"],
	files: null,
	weights: {},
	thresholds: {},
	ignoredMembers: [],
	include: [],
	exclude: [],
	requireExported: false,
	exts: [".ts", ".tsx"],
	ignoreDirs: [],
	verbose: false,
	out: null,
});

const scan = async (corpus) => {
	const main = require("../dist/main.js");
	const config = baseConfig(corpus);
	// Fill the resolved tuning/weights the same way the CLI's buildConfig does.
	const { resolveTuning } = require("../dist/tuning.js");
	config.tuning = resolveTuning({});
	if (!config.weights || Object.keys(config.weights).length === 0) config.weights = config.tuning.weights;
	if (!config.thresholds || Object.keys(config.thresholds).length === 0) config.thresholds = config.tuning.thresholds;

	const full = await measureScan(() => main.run(config));

	// Warm "save" data: the entities the run produced are the catalog.
	const entities = full.findings && full.findings.entities ? full.findings.entities : [];
	const findings = entities.length;
	const first = entities[0];
	let saveMs = null;
	if (first) {
		const { extractEntities, matchEntityAgainst } = main;
		saveMs = await medianOf(5, () => {
			const live = extractEntities([{ file: path.join(corpus, first.sourceFile), rel: first.sourceFile }], config, {});
			const others = entities.filter((e) => e.sourceFile !== first.sourceFile && e.sourceFile && e.sourceFile !== first.sourceFile);
			for (const e of live) matchEntityAgainst(e, others, config);
		});
	}
	return { wallMs: full.wallMs, peakRssMB: full.peakRssMB, findings, saveMs };
};

if (args.worker) {
	const corpus = ensureCorpus(path.join(os.tmpdir(), "md-bench-corpus"), args.size);
	const result = await scan(corpus);
	emitWorkerResult(result);
} else {
	orchestrate({ pkg: "entities-uniqueness", benchFile, args });
}
