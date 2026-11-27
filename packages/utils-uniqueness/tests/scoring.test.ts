import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { matchStructure, countAgreement } = require("../dist/matcher/structure.js");
const { matchControlFlow, alignSteps } = require("../dist/matcher/control-flow.js");
const { buildSignature, shapeHash } = require("../dist/normalize/signature.js");
const { decide } = require("../dist/decision-maker.js");

// A minimal candidate/canon pair factory. Only the fields each matcher reads
// are populated; everything else is inert.
const mk = (over: Record<string, unknown> = {}) => ({
	name: "f",
	tree: null,
	sideEffectKeys: [],
	controlFlow: { sequence: [], cfg: { kinds: [] }, defUse: { ratio: 0 } },
	signature: { name: "f", roles: [], returnRole: "other", shapeHash: "", signatureKey: "" },
	...over,
});

describe("countAgreement — empty-bag degeneracy", () => {
	// The structure group compares kind bags by sum(min)/sum(max). Two empty bags
	// share nothing, so the score is 0 — NOT 1 (the old bagJaccard returned 1 for
	// two empty bags, which made two bodyless stubs look perfectly similar).
	it("returns 0 (not 1) for two empty bags", () => {
		expect(countAgreement(new Map(), new Map()).score).toBe(0);
	});

	it("returns 0 when only one bag is empty", () => {
		const a = new Map([["return", 1]]);
		expect(countAgreement(a, new Map()).score).toBe(0);
		expect(countAgreement(new Map(), a).score).toBe(0);
	});

	it("still returns 1 for two identical non-empty bags", () => {
		const a = new Map([
			["return", 1],
			["call", 2],
		]);
		expect(
			countAgreement(
				a,
				new Map([
					["return", 1],
					["call", 2],
				]),
			).score,
		).toBe(1);
	});
});

describe("alignSteps — empty-run degeneracy (control flow is run-based, not a bag)", () => {
	// Control flow no longer compares a bag: it aligns the ordered run of steps.
	// Two empty runs share no step, so the alignment is empty.
	it("returns no pairs for two empty runs", () => {
		expect(alignSteps([], [])).toEqual([]);
	});

	it("returns no pairs when only one run is empty", () => {
		expect(alignSteps(["return"], [])).toEqual([]);
		expect(alignSteps([], ["return"])).toEqual([]);
	});

	it("pairs every step of two identical runs", () => {
		expect(alignSteps(["call", "return"], ["call", "return"])).toEqual([
			[0, 0],
			[1, 1],
		]);
	});
});

describe("matchControlFlow — trivial functions must not score 1.0", () => {
	it("two empty control flows are not perfectly similar", () => {
		const a = mk({ controlFlow: { sequence: [], cfg: { kinds: [] }, defUse: { ratio: 0 } } });
		const b = mk({ controlFlow: { sequence: [], cfg: { kinds: [] }, defUse: { ratio: 0 } } });
		const { score } = matchControlFlow(a, b);
		expect(score).toBeLessThan(1);
	});
});

describe("shapeHash — coarse collisions", () => {
	it("distinguishes different parameter counts", () => {
		const one = shapeHash(["string"], "string");
		const two = shapeHash(["string", "string"], "string");
		expect(one).not.toBe(two);
	});

	it("distinguishes different role sequences", () => {
		const ab = shapeHash(["string", "object"], "string");
		const ba = shapeHash(["object", "string"], "string");
		expect(ab).not.toBe(ba);
	});
});

describe("trivial functions are not flagged as duplicates", () => {
	// Mirrors the real false positive: optStr (v: string|null|undefined => string|undefined)
	// vs initialsOf (name: string|undefined => string|undefined) — both are one-liners
	// and were scored 0.82 "duplicate".
	const trivialPair = () => {
		const app = mk({
			nodes: 6,
			tree: { kind: "return", children: [] },
			signature: buildSignature({
				name: "optStr",
				params: [{ name: "v", type: "string|null|undefined" }],
				returnType: "string|undefined",
			}),
		});
		const canon = mk({
			nodes: 20,
			tree: { kind: "call", children: [] },
			signature: buildSignature({
				name: "initialsOf",
				params: [{ name: "name", type: "string|undefined" }],
				returnType: "string|undefined",
			}),
		});
		const signals = {
			signature: { score: 0.95, evidence: {} },
			structure: { score: 0.85, evidence: {} },
			ast: { score: 0.41, evidence: {} },
			controlFlow: { score: 1.0, evidence: {} },
		};
		return { app, canon, signals };
	};

	it("a low-complexity candidate is demoted out of the duplicate tier", () => {
		const { app, canon, signals } = trivialPair();
		const decision = decide(app, canon, {
			signals,
			weights: { signature: 0.3, structure: 0.3, ast: 0.2, controlFlow: 0.2 },
			thresholds: { error: 0.7, warn: 0.5 },
		});
		expect(decision.tier).not.toBe("error");
	});
});

describe("AST veto — a real body that does not look alike is not a duplicate", () => {
	// Mirrors the real false positives after the receiver fix: parseArgs vs
	// parseKey (sig 0.95, struct 0.83, ast 0.34, cf 1.00 -> 0.80 "duplicate"),
	// useCreateProblem vs getChompMeter (sig 1.00, struct 0.82, ast 0.31,
	// cf 0.78 -> 0.76). The bodies are genuinely different, so the low AST
	// score must veto the duplicate tier even when the coarse signals inflate
	// the weighted sum past the threshold.
	const ctx = {
		weights: { signature: 0.3, structure: 0.3, ast: 0.2, controlFlow: 0.2 },
		thresholds: { error: 0.7, warn: 0.5 },
	};

	it("a substantive candidate with a low AST score is not a duplicate", () => {
		const app = mk({ nodes: 40, tree: { kind: "block", children: [] } });
		const canon = mk({ nodes: 40, tree: { kind: "block", children: [] } });
		const signals = {
			signature: { score: 0.95, evidence: {} },
			structure: { score: 0.83, evidence: {} },
			ast: { score: 0.34, evidence: {} },
			controlFlow: { score: 1.0, evidence: {} },
		};
		const decision = decide(app, canon, { signals, ...ctx });
		// The weighted sum is ~0.85, comfortably above the 0.7 threshold, but
		// the AST score (0.34) is far below the veto line, so it must not be a
		// duplicate.
		expect(decision.confidence).toBeGreaterThan(0.7);
		expect(decision.tier).not.toBe("error");
	});

	it("a substantive candidate with a high AST score stays a duplicate", () => {
		const app = mk({ nodes: 40, tree: { kind: "block", children: [] } });
		const canon = mk({ nodes: 40, tree: { kind: "block", children: [] } });
		const signals = {
			signature: { score: 0.95, evidence: {} },
			structure: { score: 0.83, evidence: {} },
			ast: { score: 0.91, evidence: {} },
			controlFlow: { score: 1.0, evidence: {} },
		};
		const decision = decide(app, canon, { signals, ...ctx });
		expect(decision.tier).toBe("error");
	});
});

describe("similar-tier floor — the weak tail is not reported", () => {
	// Empirical finding (chomp-2 real run, 3388 "similar" rows): 72% sit at
	// confidence 0.50-0.60, barely above chance on a 4-signal weighted average
	// where 0.50 means "half the signals agree". That is not a useful "similar"
	// signal. The default similar floor was raised 0.5 → 0.6 → 0.65: below 0.65
	// the groups disagree more than they agree (constants.DEFAULT_THRESHOLDS).
	const weakPair = () => {
		const app = mk({ nodes: 20, tree: { kind: "block", children: [] } });
		const canon = mk({ nodes: 20, tree: { kind: "block", children: [] } });
		// Weighted sum 0.8*0.2 + 0.5*0.3 + 0.4*0.35 + 0.4*0.25 = 0.55 over a total
		// weight of 1.1 (decide() divides by the sum of the weights) = 0.50 —
		// below the 0.65 floor.
		const signals = {
			signature: { score: 0.8, evidence: {} },
			structure: { score: 0.5, evidence: {} },
			ast: { score: 0.4, evidence: {} },
			controlFlow: { score: 0.4, evidence: {} },
		};
		return { app, canon, signals };
	};

	it("defaults the similar floor to 0.65", () => {
		const { app, canon, signals } = weakPair();
		const decision = decide(app, canon, { signals });
		expect(decision.thresholds.warn).toBe(0.65);
	});

	it("does not report a 0.50-confidence pair as similar under the default floor", () => {
		const { app, canon, signals } = weakPair();
		const decision = decide(app, canon, { signals });
		expect(decision.confidence).toBeCloseTo(0.5, 5);
		expect(decision.tier).not.toBe("warn");
	});

	it("still reports a 0.66-confidence pair as similar under the default floor", () => {
		const { app, canon } = weakPair();
		// 0.8*0.2 + 0.6*0.3 + 0.65*0.35 + 0.65*0.25 = 0.73 over a total weight of
		// 1.1 = 0.6636 — just above the 0.65 floor, below the 0.75 duplicate
		// threshold (and ast 0.65 < 0.75 vetoes duplicate).
		const signals = {
			signature: { score: 0.8, evidence: {} },
			structure: { score: 0.6, evidence: {} },
			ast: { score: 0.65, evidence: {} },
			controlFlow: { score: 0.65, evidence: {} },
		};
		const decision = decide(app, canon, { signals });
		expect(decision.confidence).toBeCloseTo(0.6636, 4);
		expect(decision.tier).toBe("warn");
	});
});

describe("partial (part) candidates — signature weight must not be zeroed", () => {
	// A part is a Block node with no parameters, so its signature score is
	// naturally ~0. Zeroing the signature weight (totalW 1.1 → 0.9) renormalizes
	// the remaining three signals upward by ~22%, letting structure-only
	// matches (ast 0.2–0.5) cross the similar threshold. The fix keeps
	// the signature weight so the ~0 score penalizes confidence.

	const partialMk = (over: Record<string, unknown> = {}) =>
		mk({ partial: true, nodes: 10, tree: { kind: "block", children: [] }, ...over });

	it("a structure-only match (low ast) does NOT reach the similar tier", () => {
		// Mirrors the real false positive: `clampPage` block (structure 0.87,
		// ast 0.31, cf 0.89, sig 0.00). Old weights: 0.501/0.7 = 0.72 → "similar".
		// New weights: 0.592/1.1 = 0.54 → below the 0.65 floor.
		const app = partialMk();
		const canon = mk({ nodes: 10, tree: { kind: "block", children: [] } });
		const signals = {
			signature: { score: 0.0, evidence: {} },
			structure: { score: 0.87, evidence: {} },
			ast: { score: 0.31, evidence: {} },
			controlFlow: { score: 0.89, evidence: {} },
		};
		const decision = decide(app, canon, { signals });
		expect(decision.confidence).toBeLessThan(0.6);
		expect(decision.tier).not.toBe("warn");
	});

	it("a byte-for-byte body copy (high ast) still reaches the similar tier", () => {
		// Mirrors the legitimate case: a block that is the exact formatMoney
		// body (structure ~1.0, ast ~1.0, cf ~1.0, sig 0.00).
		// New weights: 0.9/1.1 = 0.82 → above the similar floor.
		const app = partialMk();
		const canon = mk({ nodes: 10, tree: { kind: "block", children: [] } });
		const signals = {
			signature: { score: 0.0, evidence: {} },
			structure: { score: 1.0, evidence: {} },
			ast: { score: 1.0, evidence: {} },
			controlFlow: { score: 1.0, evidence: {} },
		};
		const decision = decide(app, canon, { signals });
		// The block must not be dropped: confidence stays above the similar
		// floor (0.6). The tier may be "similar" or "duplicate" — both are
		// reported, so we only assert the confidence floor.
		expect(decision.confidence).toBeGreaterThanOrEqual(0.6);
		expect(decision.tier).toBeTruthy();
	});

	it("a no-param canon match with a low AST is NOT reported (no-param signature coincidence)", () => {
		// Mirrors the real false positive: `serialId` (no params) vs a 5-statement
		// Block (no params) → signature 0.95, structure 0.70, ast 0.23,
		// controlFlow 0.80 → confidence 0.62 with the current weights (0.70 with
		// the old ones). The body is NOT a copy of serialId's body — the
		// signature match is a no-param coincidence.
		// A part is only reported when the body actually looks like the canon's
		// body (high AST).
		const app = partialMk();
		const canon = mk({ nodes: 10, tree: { kind: "block", children: [] } });
		const signals = {
			signature: { score: 0.95, evidence: {} },
			structure: { score: 0.7, evidence: {} },
			ast: { score: 0.23, evidence: {} },
			controlFlow: { score: 0.8, evidence: {} },
		};
		const decision = decide(app, canon, { signals });
		expect(decision.tier).toBeFalsy();
	});
});
