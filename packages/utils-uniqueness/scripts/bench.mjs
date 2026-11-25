#!/usr/bin/env node
// UTILS-UNIQUENESS BENCHMARK.
//
// Full scan: `buildUtilsReport` over the synthetic corpus (canonical parse + app
// parse + the app↔canonical pair matrix).
// Per-save: parse ONE changed file and match it against the canonical utils the
// full scan produced (the work the ESLint rule re-runs per lint). Median of 5.
//
//   node scripts/bench.mjs --phase before --sizes 200,800

import path from "node:path";
import * as os from "node:os";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { ensureCorpus } from "../../utils-uniqueness/scripts/corpus.mjs";
import { parseBenchArgs, orchestrate, measureScan, medianOf, emitWorkerResult } from "../../utils-uniqueness/scripts/bench-lib.mjs";

const require = createRequire(import.meta.url);
const benchFile = fileURLToPath(import.meta.url);
const args = parseBenchArgs(process.argv.slice(2));

const scan = async (corpus) => {
	const main = require("../dist/main.js");
	const { normalizeOptions } = require("../dist/config.js");
	const { whenReady } = require("../dist/playgrounds/typescript.js");
	const config = normalizeOptions({ root: corpus, utilsFolder: ["src/gen"], parts: false, thresholds: { error: 0.6, warn: 0.3 } });
	await whenReady(config);
	const runArgs = { appRoots: ["src/gen"], minCluster: 3, verbose: false, parts: false };

	const full = await measureScan(() => main.buildUtilsReport(runArgs, corpus, ["src/gen"], config, null, []));
	const comp = full.findings;
	const findings = comp.matches.length;
	const canon = comp.canonUtils;

	let saveMs = null;
	if (canon && canon.length) {
		const file = path.join(corpus, "src", "gen", "f0.tsx");
		saveMs = await medianOf(5, () => {
			const live = main.parseUtils([{ file, rel: "src/gen/f0.tsx" }], config, "CANDIDATE");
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
	orchestrate({ pkg: "utils-uniqueness", benchFile, args });
}
