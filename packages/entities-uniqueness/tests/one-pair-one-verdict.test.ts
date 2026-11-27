import { afterAll, describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
const main = require("../dist/main.js");
const { TIER, CODE, KIND, VERDICT_PRIORITY, verdictRank, severityOfTier } = require("../dist/constants.js");
const { describeComp } = require("../dist/report/errorTypes/index.js");

// Owner's rule: ONE PAIR, ONE VERDICT — extract outranks duplicate outranks
// similar. A pair with an extract fact is reported as extract, at error tier:
// it is listed once, as an extraction candidate, and never again as a duplicate.
// Only a pair with NO extract fact can stay a duplicate (or a weak similarity).

const SHAPE = (name: string) =>
	[`export interface ${name} {`, "  alpha: number;", "  beta: string;", "  gamma: boolean;", "}", ""].join("\n");

const roots: string[] = [];
const rootWith = (files: Record<string, string>): string => {
	const root = mkdtempSync(path.join(os.tmpdir(), "eu-one-verdict-"));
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

const runOn = (files: Record<string, string>) => {
	const root = rootWith(files);
	const config = main.buildConfig(root, null, { roots: ["."], verbose: false, thresholds: null, weights: null });

	return { config, result: main.run(config) };
};

describe("verdict priority", () => {
	it("ladder is extract > duplicate > similar", () => {
		expect(VERDICT_PRIORITY).toEqual([TIER.Extract, TIER.Error, TIER.Warn]);
		expect(verdictRank(TIER.Extract)).toBeLessThan(verdictRank(TIER.Error));
		expect(verdictRank(TIER.Error)).toBeLessThan(verdictRank(TIER.Warn));
		// Not a verdict in the ladder: never re-tiered.
		expect(verdictRank("alias")).toBe(-1);
	});

	it("an extract verdict carries ERROR severity — the CLI reads the same map as ESLint", () => {
		expect(severityOfTier(TIER.Extract)).toBe(TIER.Error);
		expect(severityOfTier(TIER.Error)).toBe(TIER.Error);
		expect(severityOfTier(TIER.Warn)).toBe(TIER.Warn);
		expect(severityOfTier("alias")).toBe("off");
	});
});

describe("retierPairs", () => {
	const located = (name: string, sourceFile: string, line: number) => ({
		name,
		sourceFile,
		line,
		id: `${sourceFile}#${name}`,
	});
	const match = (a, b, tier) => ({ a, b, tier, decision: { tier, confidence: 0.4 }, reason: "" });

	it("promotes a duplicate to extract when the pair is an extraction fact", () => {
		const a = located("Alpha", "a.ts", 1);
		const b = located("Beta", "b.ts", 9);
		const out = main.retierPairs([match(a, b, TIER.Error)], [{ type: "extract", left: b, right: a }]);

		expect(out).toHaveLength(1);
		expect(out[0].tier).toBe(TIER.Extract);
		expect(out[0].decision.tier).toBe(TIER.Extract);
	});

	it("promotes a similar pair out of similar when the pair is an extraction candidate", () => {
		const a = located("Alpha", "a.ts", 1);
		const b = located("Beta", "b.ts", 9);
		const out = main.retierPairs([match(a, b, TIER.Warn)], [{ type: "extract", left: a, right: b }]);

		expect(out[0].tier).toBe(TIER.Extract);
		// The decision travels with the pair, so the report's tier grouping and
		// the finding code cannot disagree.
		expect(out[0].decision.tier).toBe(TIER.Extract);
	});

	it("leaves an extract verdict as it is", () => {
		const a = located("Alpha", "a.ts", 1);
		const b = located("Beta", "b.ts", 9);
		const out = main.retierPairs([match(a, b, TIER.Extract)], [{ type: "extract", left: a, right: b }]);

		expect(out[0].tier).toBe(TIER.Extract);
	});

	it("keeps a duplicate a duplicate when the pair has no extraction fact", () => {
		const a = located("Alpha", "a.ts", 1);
		const b = located("Beta", "b.ts", 9);
		const out = main.retierPairs([match(a, b, TIER.Error)], []);

		expect(out[0].tier).toBe(TIER.Error);
	});

	it("matches by identity, not by name: another pair with the same names is untouched", () => {
		const a = located("Alpha", "a.ts", 1);
		const b = located("Beta", "b.ts", 9);
		const other = [located("Alpha", "elsewhere/x.ts", 4), located("Beta", "elsewhere/y.ts", 7)];
		const out = main.retierPairs([match(a, b, TIER.Error)], [{ type: "extract", left: other[1], right: other[0] }]);

		expect(out[0].tier).toBe(TIER.Error);
	});

	it("falls back to names only for a fact that carries no location", () => {
		const a = located("Alpha", "a.ts", 1);
		const b = located("Beta", "b.ts", 9);
		const out = main.retierPairs(
			[match(a, b, TIER.Warn)],
			[{ type: "extract", left: { name: "Beta" }, right: { name: "Alpha" } }],
		);

		expect(out[0].tier).toBe(TIER.Extract);
	});

	it("leaves aliases alone — reuse is not a duplicate", () => {
		const a = located("Alias", "a.ts", 1);
		const b = located("Target", "b.ts", 9);
		const out = main.retierPairs([match(a, b, "alias")], [{ type: "extract", left: a, right: b }]);

		expect(out[0].tier).toBe("alias");
	});

	it("ignores inclusion facts — only an extraction candidate outranks a verdict", () => {
		const a = located("Big", "a.ts", 1);
		const b = located("Small", "b.ts", 9);
		const out = main.retierPairs([match(a, b, TIER.Warn)], [{ type: "inclusion", parent: a, child: b }]);

		expect(out[0].tier).toBe(TIER.Warn);
	});

	it("does not over-promote: with no facts, every verdict is untouched", () => {
		const a = located("Alpha", "a.ts", 1);
		const b = located("Beta", "b.ts", 9);
		const matches = [match(a, b, TIER.Warn)];

		expect(main.retierPairs(matches, [])).toEqual(matches);
	});
});

describe("pipeline: one pair, one verdict", () => {
	it("a pair with an extract fact is reported as extract, at error tier, exactly once", () => {
		const { config, result } = runOn({
			"alpha/one.ts": SHAPE("AlphaShape"),
			"beta/two.ts": SHAPE("BetaShape"),
		});

		expect(result.matches).toHaveLength(1);
		expect(result.matches[0].tier).toBe(TIER.Extract);
		expect(result.matches[0].decision.tier).toBe(TIER.Extract);

		const findings = describeComp({ ...result, ignoredMembers: config.ignoredMembers, tuning: config.tuning });
		const pairFindings = findings.filter((f: any) => f.left && f.right && f.code !== CODE.FilteredOut);
		const byKind = pairFindings.reduce((acc: Record<string, number>, f: any) => {
			acc[f.kind] = (acc[f.kind] ?? 0) + 1;
			return acc;
		}, {});

		// One finding for the pair, as an extraction candidate — never twice.
		expect(pairFindings).toHaveLength(result.matches.length);
		expect(byKind[KIND.Extract]).toBe(1);
		expect(byKind[KIND.Duplicate] ?? 0).toBe(0);
		expect(byKind[KIND.Similar] ?? 0).toBe(0);
	});
});
