import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import * as os from "node:os";
import * as path from "node:path";

// PERF REGRESSION — the guards behind phase X-F/X-G.
//
// The heritage closure used to be rebuilt for EVERY pair (O(n³)) and the
// property/method name sets for every pair too. This test scans a synthetic
// corpus and pins two generous budgets: the full scan, and one live entity's
// per-save match against the whole catalog. Budgets are deliberately loose —
// they catch an algorithmic regression (the old O(n³) scan of this corpus took
// tens of seconds) without flaking on a loaded CI box.
const require = createRequire(import.meta.url);
const main = require("../dist/main.js");
const { resolveTuning } = require("../dist/tuning.js");
const { ensureCorpus } = await import("../../utils-uniqueness/scripts/corpus.mjs");

const N = 120;

const configFor = (root: string) => {
	const tuning = resolveTuning({});

	return {
		root,
		roots: ["src/gen"],
		files: null,
		weights: tuning.weights,
		thresholds: tuning.thresholds,
		tuning,
		ignoredMembers: [],
		include: [],
		exclude: [],
		requireExported: false,
		exts: [".ts", ".tsx"],
		ignoreDirs: [],
		verbose: false,
		out: null,
	};
};

describe("perf — entities scan stays near-quadratic, not cubic", () => {
	it("scans a corpus and matches one live entity within generous budgets", { timeout: 120_000 }, () => {
		const benchRoot = path.join(os.tmpdir(), "eu-perf-bench");
		const corpus = ensureCorpus(benchRoot, N);
		const config = configFor(corpus);

		const started = Date.now();
		const result = main.run(config);
		const scanMs = Date.now() - started;

		expect(result.entities.length).toBeGreaterThan(N);
		expect(scanMs).toBeLessThan(60_000);

		const first = result.entities[0];
		const others = result.entities.filter((e) => e.sourceFile !== first.sourceFile);
		const saveStart = Date.now();
		const live = main.extractEntities(
			[{ file: path.join(corpus, first.sourceFile), rel: first.sourceFile }],
			config,
			{},
		);
		for (const e of live) main.matchEntityAgainst(e, others, config);
		const saveMs = Date.now() - saveStart;

		// The old O(n³) save path took ~1s on 800 files (~2400 entities).
		expect(saveMs).toBeLessThan(3_000);
	});
});
