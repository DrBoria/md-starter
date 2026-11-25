#!/usr/bin/env node
// COMPONENT-UNIQUENESS BENCHMARK.
//
// Full scan: `buildComponentReport` over the synthetic corpus (component parse +
// the app↔canonical tree-alignment matrix).
// Per-save: parse ONE changed component and match it against the canonical
// components the full scan produced. Median of 5.
//
//   node scripts/bench.mjs --phase before --sizes 200,800

import path from "node:path";
import * as os from "node:os";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { ensureCorpus, corpusFiles } from "../../utils-uniqueness/scripts/corpus.mjs";
import { parseBenchArgs, orchestrate, measureScan, medianOf, emitWorkerResult } from "../../utils-uniqueness/scripts/bench-lib.mjs";

const require = createRequire(import.meta.url);
const benchFile = fileURLToPath(import.meta.url);
const args = parseBenchArgs(process.argv.slice(2));

const scan = async (corpus) => {
	const main = require("../dist/main.js");
	const { normalizeOptions, isIgnored } = require("../dist/config.js");
	const { whenReady } = require("../dist/playgrounds/style.js");
	const config = normalizeOptions({ root: corpus, componentsFolder: ["src/gen"], framework: "react", parts: false, thresholds: { error: 0.5, warn: 0.2 } });
	await whenReady(config);
	const relPosix = (abs) => path.relative(corpus, abs).split(path.sep).join("/");
	const shouldSkip = (abs) => isIgnored(relPosix(abs), [], config.exclude);
	const runArgs = { appRoots: ["src/gen"], minCluster: 3, verbose: false, rawHtml: false, parts: false };

	const full = await measureScan(() => main.buildComponentReport(runArgs, corpus, ["src/gen"], shouldSkip, config, null, []));
	const comp = full.findings;
	const findings = comp.matches.length;

	let saveMs = null;
	// Canon parsed ONCE outside the timed window; the metric is the per-save pair
	// matrix (one live component vs every canonical one).
	const canonFiles = corpusFiles(corpus).map((file) => ({ file, rel: path.relative(corpus, file).split(path.sep).join("/") }));
	const canon = main.parseComponents(canonFiles, null, config);
	if (canon.length) {
		const file = path.join(corpus, "src", "gen", "f0.tsx");
		saveMs = await medianOf(5, () => {
			const live = main.parseComponents([{ file, rel: "src/gen/f0.tsx" }], null, config);
			main.matchPairs(live, canon, config);
		});
	}
	return { wallMs: full.wallMs, peakRssMB: full.peakRssMB, findings, saveMs };
};

if (args.worker) {
	const corpus = ensureCorpus(path.join(os.tmpdir(), "md-bench-corpus"), args.size);
	const result = await scan(corpus);
	emitWorkerResult(result);
} else {
	orchestrate({ pkg: "component-uniqueness", benchFile, args });
}
