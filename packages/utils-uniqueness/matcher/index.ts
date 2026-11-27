"use strict";

import { createStagedBound } from "@md-code/utils/algos";
import { SIGNAL, TIER } from "@md-code/utils-uniqueness/constants.js";
import { GROUPS, applicableOf, resolveThresholds, resolveWeights } from "@md-code/utils-uniqueness/decision-maker.js";
import { matchSignature } from "./signature";
import { matchStructure } from "./structure";
import { matchAst } from "./tree";
import { matchControlFlow } from "./control-flow";

// For a partial candidate (a block inside a function body), restrict the
// canonical side to the comparable sub-signals so the part is not penalized
// for the canonical function's surrounding scaffolding.
const restrictTo = (candidate, canon) => {
	if (!candidate.partial) return canon;
	const calls = new Set(candidate.calls || []);
	const sharedCalls = (canon.calls || []).filter((c) => calls.has(c));

	return {
		...canon,
		calls: sharedCalls,
		sharedSideEffects: canon.sideEffects.filter((effect) =>
			candidate.sideEffects.some((own) => own.key === effect.key),
		),
	};
};

// The override maps are built ONCE per configuration, not once per pair: the
// per-tree caches in the matchers validate their entries against the IDENTITY of
// these objects, and a fresh `{}` per pair would defeat them.
const DEFAULT_LIMITS = Object.freeze({});
const DEFAULT_RELIABILITY = Object.freeze({});
const matcherOptionsOf = (opts) => ({
	reliability: opts?.reliability ?? DEFAULT_RELIABILITY,
	limits: opts?.limits ?? DEFAULT_LIMITS,
});

// The lowest confidence that can still become a finding: `decide` reports at
// `thresholds.Error` (with a duplicate gate) or at `thresholds.Warn` (with the
// similar-tier gates), so nothing below the SMALLER of the two is ever reported.
// Both thresholds are read by the same resolver `decide` uses, so a config that
// moves them moves the floor with them.
const floorOf = (opts) => {
	const thresholds = resolveThresholds(opts);

	return Math.min(thresholds[TIER.Error], thresholds[TIER.Warn]);
};

// ── THE PRODUCTION PATH: FOUR GROUPS, CHEAPEST FIRST, STOPPED BY A PROOF ────
//
// `decide` reports a pair only when `Σ w_k·s_k / Σ w_k` reaches the floor. The
// four groups cost very different amounts (signature ≪ structure < ast ≪
// control flow: an O(n·m) alignment), so they are computed in that order and
// after each one `@md-code/utils/algos`'s staged bound asks whether the pair can
// still reach the floor if EVERY group not computed yet scores a perfect 1.
//
// WHY SKIPPING THE REST CANNOT LOSE A FINDING (the bound, in full):
//   · each group score is clamped to [0, 1] before the average, so an uncomputed
//     group can contribute no more than its own weight;
//   · assuming every uncomputed group at 1 gives an upper bound, because adding a
//     term cannot LOWER an average;
//   · the denominator drops exactly the groups `decide` drops — the weights come
//     from `resolveWeights`, the partial-candidate groups from `decide`'s own
//     `applicableOf`, and a group whose evidence is `applicable: false` leaves
//     the denominator here at the same step it would there.
// Therefore `bound < floor` ⇒ `confidence < floor` ⇒ `decide` yields no tier, and
// a pair with no tier is neither a finding nor a dropped entry (see `matchPairs`).
// Vetoes are irrelevant to this argument: they can only DEMOTE a tier, never
// create one.
//
// `matchSignalsReference` below is the SAME four groups computed unconditionally:
// it is the oracle the parity tests compare against, and the only path the tests
// take.
const matchSignals = (candidate, canon, opts) => {
	const target = restrictTo(candidate, canon);
	// WHICH WEIGHT ONE MATCH IS WORTH is the engine's default (`RELIABILITY`), and the
	// owner can set any of them from the ESLint config: `weights.evidence: { type: 0.3 }`.
	// The evidence LIMITS (`CONSTANT`s inside the maths) can be overridden the same
	// way: `limits: { VERDICT_BETA: 2 }`. Both are handed down as OVERRIDE maps, so a
	// matcher never reaches for configuration.
	const matcherOptions = matcherOptionsOf(opts);
	const bound = createStagedBound({
		weights: resolveWeights(opts),
		floor: floorOf(opts),
		// A partial candidate's groups are decided by `decide`'s OWN rule, imported,
		// so the bound cannot drift from the verdict.
		inapplicable: candidate.partial ? GROUPS.filter((key) => applicableOf(candidate)[key] === false) : [],
	});

	const signature = matchSignature(candidate, target, matcherOptions);
	if (!bound.fold(SIGNAL.Signature, { score: signature.score })) return { pruned: true };

	const structure = matchStructure(candidate, target, matcherOptions);
	if (!bound.fold(SIGNAL.Structure, { score: structure.score, applicable: structure.evidence.applicable }))
		return { pruned: true };

	const ast = matchAst(candidate, target, matcherOptions);
	if (!bound.fold(SIGNAL.Ast, { score: ast.score })) return { pruned: true };

	const controlFlow = matchControlFlow(candidate, target, matcherOptions);
	// The last fold cannot prune (once every weighted group is in, the bound IS the
	// confidence and the verdict decides), so the value is deliberately unused.
	bound.fold(SIGNAL.ControlFlow, { score: controlFlow.score, applicable: controlFlow.evidence.applicable });

	return { pruned: false, signals: { signature, structure, ast, controlFlow } };
};

// THE ORACLE: every group, unconditionally. Used by the parity tests only.
const matchSignalsReference = (candidate, canon, opts) => {
	const target = restrictTo(candidate, canon);
	const matcherOptions = matcherOptionsOf(opts);

	return {
		signature: matchSignature(candidate, target, matcherOptions),
		structure: matchStructure(candidate, target, matcherOptions),
		ast: matchAst(candidate, target, matcherOptions),
		controlFlow: matchControlFlow(candidate, target, matcherOptions),
	};
};

export { matchSignals, matchSignalsReference };
