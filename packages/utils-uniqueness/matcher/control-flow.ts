"use strict";

// ---------------------------------------------------------------------------
// Group 4 — Control flow.
//
// The question is the RUN, not the bag: which blocks happen in the same order,
// one after another, on both sides — `call, call, return, try, catch, var-destr`.
//
// Two bodies that both call something are not the same body; two bodies that
// walk the same chain of blocks are. And the chain is weighted by RARITY: a
// `var` is in every function and proves little, a `try`/`catch` or a
// `var-destr` is rare and proves a lot. The weights are the edge weights of the
// graph, and the best chain is the heaviest path through the aligned sequences.
//
// PRO is the matched ordered CHAIN itself, weighted by RARITY and run-discounted
// (diversity > quantity). The denominator is the LARGER side's sequence, carrying
// the SAME run/diversity discount structure applies: a pile of identical adjacent
// steps is one habit, not N facts. The steps left out of the chain are the
// uncovered remainder, counted once. WHAT counts as the same step is the shared
// vocabulary (`stepsMatch` → `INTERCHANGEABLE_KINDS`); this group differs from
// structure ONLY in how it COUNTS the chain (longest/heaviest ordered).
// ---------------------------------------------------------------------------

import { coverageScore, runPieces } from "@md-code/utils-uniqueness/evidence.js";
import { flowRarity, isInterchangeable, baseKind } from "@md-code/utils-uniqueness/constants.js";

// Rarer kind → heavier edge. The ORDER is the vocabulary's (`constants →
// FLOW_RARITY`), not something read off these two bodies: the same step must
// weigh the same in every pair.
const weightsOf = (left, right) => {
	const weight = new Map();
	for (const kind of [...left, ...right]) weight.set(kind, flowRarity(kind));

	return weight;
};

// TWO STEPS CORRESPOND when they are the SAME fact (`a === b`) or a mechanism
// REWRITE of one another — and the rewrite table is `INTERCHANGEABLE_KINDS`, the
// shared vocabulary structure and AST already read. No private "which kinds are
// the same" rule lives here: `var:const` is compared as `var`, and a `.then` call
// against an `await` is the same mechanism.
// ...AND THE ANSWER IS MEMOISED. `alignSteps` asks this question once per cell
// of its DP matrix — for a pair of ~15-step bodies that is ~225 asks, and every
// pair in a repo run asks again. The answer depends on the two kinds ONLY, and
// there are a few dozen kinds, so a two-level map turns it into one lookup: the
// memo never holds more than |kinds|² entries. Results are identical by
// construction — the memo stores the value of the expression below.
const stepMatchMemo = new Map();
const stepsMatch = (a, b) => {
	let row = stepMatchMemo.get(a);
	if (!row) {
		row = new Map();
		stepMatchMemo.set(a, row);
	}
	const hit = row.get(b);
	if (hit !== undefined) return hit;
	const matched = a === b || isInterchangeable(baseKind(a), baseKind(b));
	row.set(b, matched);

	return matched;
};

// The weight ONE correspondence proves: a full match is the step's own weight, a
// rewrite the WEAKER of the two mechanisms (a `call` for a `for` proves as much as
// the cheaper side says).
const pairWorth = (a, b, worth) => (a === b ? worth(a) : Math.min(worth(a), worth(b)));

/**
 * WHICH steps correspond: the LONGEST, HEAVIEST run of MATCHING steps in the same
 * order. This IS the heaviest ordered chain. "Matching" is the shared vocabulary
 * (`stepsMatch`): an interchangeable rewrite (a `for` against a `reduce`, an
 * `await` against a `.then`) is a matched fact here too, so a restructured pipeline
 * is credited for the mechanism it shares — control flow differs from structure
 * only in HOW IT COUNTS the chain, never in WHAT counts as the same step.
 */
const alignSteps = (left, right, weight = null) => {
	const rows = left.length + 1;
	const cols = right.length + 1;
	const worth = (kind) => (weight ? (weight.get(kind) ?? 1) : 1);
	// ONE flat Float64Array instead of `rows` row arrays: the cell values are
	// WEIGHTS (fractions of a step's weight), so they are floats, not integers —
	// and the flat buffer is one allocation per pair instead of `rows` of them.
	// The arithmetic is cell-for-cell the same expression, in the same order.
	const value = new Float64Array(rows * cols);
	const cell = (i, j) => i * cols + j;
	for (let i = 1; i < rows; i += 1) {
		for (let j = 1; j < cols; j += 1) {
			value[cell(i, j)] = stepsMatch(left[i - 1], right[j - 1])
				? value[cell(i - 1, j - 1)] + pairWorth(left[i - 1], right[j - 1], worth)
				: Math.max(value[cell(i - 1, j)], value[cell(i, j - 1)]);
		}
	}
	const pairs = [];
	let i = left.length;
	let j = right.length;
	while (i > 0 && j > 0) {
		if (stepsMatch(left[i - 1], right[j - 1])) {
			pairs.push([i - 1, j - 1]);
			i -= 1;
			j -= 1;
			continue;
		}
		if (value[cell(i - 1, j)] >= value[cell(i, j - 1)]) i -= 1;
		else j -= 1;
	}

	return pairs.reverse();
};

// The SAME list the board numbers: the sites, in row order. The KEY is the bare
// step kind (`var:const`, `call`) — the same fact identity structure uses; the
// site's `path` is display context and never enters the match.
// The keys depend on ONE side only, so the sorted list is kept per side: the
// same candidate is aligned against every canonical util, and the sort (plus the
// copy of the site list) was being redone for each of them.
const keysCache = new WeakMap();
const keysOf = (source) => {
	const flow = source?.controlFlow;
	if (!flow) return [];
	const cached = keysCache.get(flow);
	if (cached) return cached;
	const sites = [...(flow.sequenceSites ?? [])].sort(
		(a, b) => (a.line ?? 0) - (b.line ?? 0) || (a.column ?? 0) - (b.column ?? 0),
	);
	const keys = sites.map((site) => site.kind);
	const value = keys.length > 0 ? keys : [...(flow.sequence ?? [])];
	keysCache.set(flow, value);

	return value;
};

const sumOf = (pieces) => pieces.reduce((sum, piece) => sum + piece, 0);

// The weight of an ordered stretch of steps WITH the run/diversity discount: a
// stretch of identical adjacent steps is one habit, not N facts. This reuses the
// SAME discount structure applies (`runPieces`, `RUN_DECAY`): `runPieces` at unit
// weight hands back the per-observation decay factor, which is then scaled by the
// step's own rarity weight. Observations are `{ position, form, weight }`.
const discountedWeight = (observations, limits) => {
	if (observations.length === 0) return 0;
	const sorted = [...observations].sort((a, b) => a.position - b.position);
	const decay = runPieces(
		sorted.map(({ position, form }) => ({ position, form })),
		1,
		limits,
	);

	return decay.reduce((sum, factor, at) => sum + factor * sorted[at].weight, 0);
};

// One ordered side's steps as discount observations, positioned by their index and
// formed by their kind so adjacent identical constructs decay.
const sideObservations = (keys, weight) =>
	keys.map((kind, at) => ({ position: at, form: kind, weight: weight.get(kind) ?? 1 }));

// …and one side's DISCOUNTED WEIGHT depends on that side only (its kinds, their
// rarity and the limits), not on the pair. The candidate side is the same object
// in every pair of a scan, so it is computed once per side instead of twice per
// pair. The cache is keyed by the side's flow object and validated against the
// LIMITS object, which the matcher hands down unchanged for a whole run.
const sideWeightCache = new WeakMap();
const sideWeight = (keys, weight, limits, flow) => {
	const cached = flow ? sideWeightCache.get(flow) : null;
	if (cached && cached.limits === limits && cached.size === keys.length) return cached.value;
	const value = discountedWeight(sideObservations(keys, weight), limits);
	if (flow) sideWeightCache.set(flow, { limits, size: keys.length, value });

	return value;
};

// ── THE CONTROL-FLOW GROUP · WEIGHTED COVERAGE (CHAIN / LARGER-SIDE, DISCOUNTED) ─
//
//   score = discounted weight of the matched ordered chain
//         / discounted weight of the LARGER side's sequence
//
// The aligned run is the numerator; the larger side's full weight — with the same
// run/diversity discount structure applies — is the denominator. The steps that did
// not join the run are the uncovered remainder, counted ONCE. When one side is a PART,
// the denominator is that side's own weight, not the canon's surplus.
const matchControlFlow = (candidate, canon, opts: any = {}) => {
	const limits: any = opts.limits ?? {};
	const left = keysOf(candidate);
	const right = keysOf(canon);
	const weight = weightsOf(left, right);

	const pairs = alignSteps(left, right, weight);
	const runKinds = pairs.map(([at]) => left[at]);
	// The matched chain, discounted exactly like the denominator: a matched run of
	// identical steps is discounted the same way on both sides, so the score reads as
	// "how much of the heavier skeleton the shared chain covers".
	const chainObservations = pairs.map(([at, other], position) => {
		const a = left[at];
		const b = right[other];
		const worth = (kind) => weight.get(kind) ?? 1;
		return {
			position,
			// A rewrite pairs two different kinds; keeping both in the form stops two
			// DIFFERENT rewrites from decaying as if they were one habit.
			form: a === b ? a : `${a}\u0000${b}`,
			weight: pairWorth(a, b, worth),
		};
	});
	const runWeight = discountedWeight(chainObservations, limits);
	const leftWeight = sideWeight(left, weight, limits, candidate?.controlFlow);
	const rightWeight = sideWeight(right, weight, limits, canon?.controlFlow);
	const denominator = candidate.partial ? leftWeight : Math.max(leftWeight, rightWeight);
	const rewriteSteps = pairs.filter(([at, other]) => left[at] !== right[other]).length;
	// Every step of both sides is either in the run or a one-sided leftover; the
	// report draws exactly this many lanes+stubs.
	const observedSteps = left.length + right.length - pairs.length;

	return {
		score: coverageScore(runWeight, denominator),
		evidence: {
			// Two empty runs are nothing observed, not a disagreement (see structure).
			applicable: left.length > 0 || right.length > 0,
			run: pairs.length,
			runWeight: Math.round(runWeight * 100) / 100,
			flowWeight: Math.round(denominator * 100) / 100,
			runKinds,
			candidateFlow: left,
			canonicalFlow: right,
			// Interchangeably-paired steps (a rewrite) are MATCHED run steps.
			rewriteSteps,
			observedSteps,
		},
	};
};

export { matchControlFlow, weightsOf, alignSteps, keysOf };
