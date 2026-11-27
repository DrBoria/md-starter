import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import * as os from "node:os";
import * as path from "node:path";

// PERF REGRESSION — utils-uniqueness.
//
// Guards the pair-matrix work: structural sites are memoised per candidate (not
// re-walked per pair) and a SIZE_RATIO prefllter skips pairs whose bodies cannot
// be copies. Budgets are loose on purpose — they catch an algorithmic
// regression, not load noise.
const require = createRequire(import.meta.url);
const main = require("../dist/main.js");
const { normalizeOptions } = require("../dist/config.js");
const { whenReady } = require("../dist/playgrounds/typescript.js");
const { ensureCorpus } = await import("../../utils-uniqueness/scripts/corpus.mjs");

const N = 120;

describe("perf — utils scan and per-save match", () => {
	it("scans a corpus and matches one changed file within generous budgets", { timeout: 120_000 }, async () => {
		const corpus = ensureCorpus(path.join(os.tmpdir(), "uu-perf-bench"), N);
		const config = normalizeOptions({
			root: corpus,
			utilsFolder: ["src/gen"],
			parts: false,
			thresholds: { error: 0.6, warn: 0.3 },
		});
		await whenReady(config);

		const started = Date.now();
		const comp = await main.buildUtilsReport(
			{ appRoots: ["src/gen"], minCluster: 3, verbose: false, parts: false },
			corpus,
			["src/gen"],
			config,
			null,
			[],
		);
		const scanMs = Date.now() - started;

		expect(comp.canonUtils.length).toBeGreaterThan(50);
		expect(scanMs).toBeLessThan(60_000);

		const file = path.join(corpus, "src", "gen", "f0.tsx");
		const saveStart = Date.now();
		const live = main.parseUtils([{ file, rel: "src/gen/f0.tsx" }], config, "CANDIDATE");
		main.matchPairs(live, comp.canonUtils, config);
		const saveMs = Date.now() - saveStart;

		expect(saveMs).toBeLessThan(3_000);
	});
});
