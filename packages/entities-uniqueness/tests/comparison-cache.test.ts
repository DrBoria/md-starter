import { afterAll, describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
const main = require("../dist/main.js");
const { contentKey, pairHash, createComparisonCache } = require("../dist/matcher/comparison-cache.js");
const { matchSignals } = require("../dist/matcher/index.js");

// Owner's rule: the comparison step is memoised by the CONTENT of the two
// sides, never by file path or object identity, and the cache lives for one run.

const entity = (name: string, sourceFile: string, properties: Array<[string, string]>) => ({
	id: `${sourceFile}#${name}`,
	name,
	kind: "interface",
	sourceFile,
	line: 1,
	properties: properties.map(([propName, type]) => ({ name: propName, type })),
	methods: [],
	extends: [],
	implements: [],
	exported: true,
});

const roots: string[] = [];
const rootWith = (files: Record<string, string>): string => {
	const root = mkdtempSync(path.join(os.tmpdir(), "eu-cache-"));
	for (const [rel, text] of Object.entries(files)) {
		const abs = path.join(root, rel);
		mkdirSync(path.dirname(abs), { recursive: true });
		writeFileSync(abs, text, "utf8");
	}
	roots.push(root);

	return root;
};

afterAll(() => {
	for (const root of roots) rmSync(root, { recursive: true, force: true });
});

describe("contentKey", () => {
	it("serializes path-free content: the same text at a different path is the same key", () => {
		const one = entity("Shape", "a/one.ts", [["alpha", "number"]]);
		const copy = entity("Shape", "b/two.ts", [["alpha", "number"]]);

		expect(contentKey(one)).toBe(contentKey(copy));
	});

	it("separates content that differs, including through a one-character type change", () => {
		const one = entity("Shape", "a/one.ts", [["alpha", "number"]]);
		const other = entity("Shape", "a/one.ts", [["alpha", "string"]]);

		expect(contentKey(one)).not.toBe(contentKey(other));
	});

	it("keys the memo by a 16-hex hash of both sides' content", () => {
		const one = entity("Shape", "a/one.ts", [["alpha", "number"]]);
		const twin = entity("Shape", "b/two.ts", [["alpha", "number"]]);
		const other = entity("Shape", "c/three.ts", [["alpha", "string"]]);
		const cache = createComparisonCache();

		cache.compare(one, twin, () => ({ score: 0.7 }));
		cache.compare(one, other, () => ({ score: 0.1 }));

		const sameContentElsewhere = pairHash(contentKey(twin), contentKey(one));
		const differentContent = pairHash(contentKey(one), contentKey(other));
		expect(sameContentElsewhere).toMatch(/^[0-9a-f]{16}$/);
		expect(sameContentElsewhere).not.toBe(differentContent);
		// Two distinct comparisons, two entries — the key follows content only.
		expect(cache.stats().size).toBe(2);
	});

	it("sorts the two content keys canonically: A->B and B->A are one key", () => {
		const one = entity("Shape", "a/one.ts", [["alpha", "number"]]);
		const other = entity("Shape", "c/three.ts", [["alpha", "string"]]);

		expect(pairHash(contentKey(one), contentKey(other))).toBe(pairHash(contentKey(other), contentKey(one)));
	});
});

describe("per-run comparison cache", () => {
	it("computes the same comparison once, even for equal content at different paths", () => {
		const cache = createComparisonCache();
		let computed = 0;
		const compute = () => {
			computed += 1;
			return { score: 0.7, hasEvidence: true, evidence: [] };
		};

		const first = cache.compare(
			entity("Shape", "a/one.ts", [["alpha", "number"]]),
			entity("Shape", "b/two.ts", [["alpha", "number"]]),
			compute,
		);
		const second = cache.compare(
			entity("Shape", "c/three.ts", [["alpha", "number"]]),
			entity("Shape", "d/four.ts", [["alpha", "number"]]),
			compute,
		);

		expect(computed).toBe(1);
		expect(second).toBe(first);
	});

	it("does not share state between two runs", () => {
		const computes: number[] = [];

		for (const run of [0, 1]) {
			const cache = createComparisonCache();
			let computed = 0;
			cache.compare(
				entity("Shape", "a/one.ts", [["alpha", "number"]]),
				entity("Shape", "b/two.ts", [["alpha", "number"]]),
				() => {
					computed += 1;
					return { score: 0.5 };
				},
			);
			computes.push(computed);
		}

		// A fresh cache per run computes again: nothing leaked across runs.
		expect(computes).toEqual([1, 1]);
	});

	it("counts a pair reached through both directions once", () => {
		const cache = createComparisonCache();
		let computed = 0;
		const compute = () => {
			computed += 1;
			return { score: 0.7 };
		};

		cache.compare(
			entity("Shape", "a/one.ts", [["alpha", "number"]]),
			entity("Shape", "b/two.ts", [["alpha", "number"]]),
			compute,
		);
		cache.compare(
			entity("Shape", "b/two.ts", [["alpha", "number"]]),
			entity("Shape", "a/one.ts", [["alpha", "number"]]),
			compute,
		);

		expect(computed).toBe(1);
		expect(cache.stats()).toEqual({ size: 1, hits: 1, misses: 1 });
	});

	it("drops every entry when the run ends", () => {
		const cache = createComparisonCache();

		cache.compare(
			entity("Shape", "a/one.ts", [["alpha", "number"]]),
			entity("Shape", "b/two.ts", [["alpha", "number"]]),
			() => ({ score: 0.7 }),
		);
		expect(cache.stats().size).toBe(1);

		cache.clear();
		expect(cache.stats()).toEqual({ size: 0, hits: 0, misses: 0 });
	});

	it("is transparent: cached verdicts equal uncached verdicts for every pair", () => {
		const pkgRoot = path.resolve(import.meta.dirname, "..");
		const config = main.buildConfig(pkgRoot, null, { roots: ["tests/duplicates"], verbose: false });
		const { files } = main.collectFiles(["tests/duplicates"], pkgRoot, config);
		const entities = main.extractEntities(files, config);
		const { createHeritageContext } = require("../dist/matcher/heritage.js");
		const opts = { tuning: config.tuning, ignoredMembers: config.ignoredMembers, entities };
		const cached = {
			...opts,
			heritageContext: createHeritageContext(entities),
			comparisonCache: createComparisonCache(),
		};
		const plain = { ...opts, heritageContext: createHeritageContext(entities) };
		// The comparison is symmetric (the cache shares A->B with B->A), so what
		// must not change is the VERDICT: tier, confidence and every signal score.
		const verdictOf = (a, b) => {
			const signals = matchSignals(a, b, cached);
			const decision = main.decide(a, b, { signals, weights: config.weights, thresholds: config.thresholds });
			const scores = Object.fromEntries(
				Object.entries(signals).map(([key, signal]: [string, any]) => [key, signal.score]),
			);

			return { tier: decision.tier, confidence: decision.confidence, scores };
		};
		const plainVerdictOf = (a, b) => {
			const signals = matchSignals(a, b, plain);
			const decision = main.decide(a, b, { signals, weights: config.weights, thresholds: config.thresholds });
			const scores = Object.fromEntries(
				Object.entries(signals).map(([key, signal]: [string, any]) => [key, signal.score]),
			);

			return { tier: decision.tier, confidence: decision.confidence, scores };
		};

		expect(entities.length).toBeGreaterThan(1);
		for (const a of entities) {
			for (const b of entities) {
				if (a.id === b.id) continue;
				expect(verdictOf(a, b)).toEqual(plainVerdictOf(a, b));
			}
		}
	});

	it("re-reads changed content on the next run instead of reusing a stale verdict", () => {
		const shape = (name: string, prop: string) =>
			[`export interface ${name} {`, `  ${prop}: number;`, "  beta: string;", "  gamma: boolean;", "}", ""].join("\n");
		const root = rootWith({ "alpha/one.ts": shape("AlphaShape", "alpha"), "beta/two.ts": shape("BetaShape", "alpha") });
		const config = () => main.buildConfig(root, null, { roots: ["."], verbose: false });

		const first = main.run(config());
		expect(first.matches.length).toBeGreaterThan(0);

		// Same paths, different content: a stale cache keyed by path would still
		// report the old verdict.
		writeFileSync(path.join(root, "beta/two.ts"), shape("BetaShape", "delta"), "utf8");
		const second = main.run(config());

		const shared = second.matches.filter((m: any) => m.a.name === "AlphaShape" || m.b.name === "AlphaShape");
		const keys = new Set(second.matches.map((m: any) => [m.a.id, m.b.id].sort().join("|")));
		expect(keys.has(["alpha/one.ts#AlphaShape", "beta/two.ts#BetaShape"].sort().join("|"))).toBe(false);
		expect(shared.length).toBeLessThanOrEqual(first.matches.length);
	});
});
