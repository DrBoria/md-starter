import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import * as os from "node:os";
import * as path from "node:path";

// PERF REGRESSION — component-uniqueness.
//
// Guards the component pair matrix. Budgets are loose: they catch an algorithmic
// regression in parsing/alignment, not CI load.
const require = createRequire(import.meta.url);
const main = require("../dist/main.js");
const { normalizeOptions, isIgnored } = require("../dist/config.js");
const { whenReady } = require("../dist/playgrounds/style.js");
const { ensureCorpus } = await import("../../utils-uniqueness/scripts/corpus.mjs");

const N = 120;

describe("perf — component scan", () => {
	it("scans a corpus within a generous budget", { timeout: 120_000 }, async () => {
		const corpus = ensureCorpus(path.join(os.tmpdir(), "cu-perf-bench"), N);
		const config = normalizeOptions({
			root: corpus,
			componentsFolder: ["src/gen"],
			framework: "react",
			parts: false,
			thresholds: { error: 0.5, warn: 0.2 },
		});
		await whenReady(config);
		const relPosix = (abs: string) => path.relative(corpus, abs).split(path.sep).join("/");
		const shouldSkip = (abs: string) => isIgnored(relPosix(abs), [], config.exclude);

		const started = Date.now();
		const comp = await main.buildComponentReport(
			{ appRoots: ["src/gen"], minCluster: 3, verbose: false, rawHtml: false, parts: false },
			corpus,
			["src/gen"],
			shouldSkip,
			config,
			null,
			[],
		);
		const scanMs = Date.now() - started;

		expect(comp.canonCount).toBeGreaterThan(20);
		expect(scanMs).toBeLessThan(60_000);
	});
});
