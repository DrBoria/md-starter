"use strict";

// ── THE FUNCTION DOMAIN'S EVIDENCE TABLES ───────────────────────────────────
//
// The ARITHMETIC (clamp, saturate, ratio, weighted coverage, runs, mass,
// display) is generic and lives in `@md-code/utils`: it knows nothing about
// ASTs, signatures or control flow, so another domain can run the same maths on
// its own observations.
//
// What stays HERE is the CALIBRATION only this domain can make: how much one
// shared parameter, one shared node, one shared name is worth when deciding
// whether two FUNCTIONS are the same, and how fast a run of same-form items
// stops counting. A component domain calibrates DOM nodes.
//
// The names are the ones this domain always used, so every importer keeps
// working without a path change; each one is now a thin read of the generic
// primitive, not a second implementation.

import { atLeast, clamp01, ratio, saturate } from "@md-code/utils/math";
import { combine, effectiveMass as massOf, runDiscount as discountAt, runPieces as piecesOf, weigh } from "@md-code/utils/evidence";
import type { Observation } from "@md-code/utils/evidence";
import { percent, shareLabel } from "@md-code/utils/format";
import { EVIDENCE_LIMITS } from "./constants";

export { clamp01, saturate, combine };
export type { Observation };

/** The run retention this domain applies when a caller states none. */
const RUN_DECAY = EVIDENCE_LIMITS.RUN_DECAY;

/** A caller's overrides: either spelling of the same limit. */
interface RunLimits {
	readonly RUN_DECAY?: number;
	readonly runDecay?: number;
}

/** The retention to use, in the caller's override order. */
const decayOf = (limits: RunLimits | null | undefined): number =>
	limits?.RUN_DECAY ?? limits?.runDecay ?? RUN_DECAY;

/** A row's weight with the number of items behind it. */
interface WeightedRow {
	readonly confidence: number;
	readonly count: number;
}

/** `matched / total` clamped into [0, 1]; 0 when there is nothing to compare. */
const coverageScore = (matched: number, total: number): number => ratio(matched, total);

/** The same share under the name the AST side uses. */
const correspondence = (matched: number, total: number): number => ratio(matched, total);

/** Whether the accumulated evidence mass clears a gate. */
const hasEnoughEvidence = (mass: number, min: number): boolean => atLeast(mass, min);

/** One group's value, weighed by how much that group stands for overall. */
const weighed = (value: number, weight: number, groups: number): number => weigh(value, weight, groups);

/** A share as the reader sees it: whole below 99, one decimal above it. */
const percentOf = (value: number): string => percent(value, { cap: 99.9, decimalsFrom: 99 });

/** One item's label: the bare word when the share is whole, else `word · 62%`. */
const pieceWord = (word: string, matched: number, total: number): string =>
	shareLabel(word, ratio(matched, total), percentOf);

/** The mean of rows, weighted by how many items each row stands for. */
const meanOf = (rows: readonly WeightedRow[]): number => {
	const total = rows.reduce((sum, row) => sum + row.count, 0);

	return total === 0 ? 0 : rows.reduce((sum, row) => sum + row.confidence * row.count, 0) / total;
};

/** The retention of the `index`-th item of a run. */
const runDiscount = (index: number, limits?: RunLimits): number => discountAt(index, decayOf(limits));

/** One discounted piece per observation. */
const runPieces = (observations: readonly Observation[], weight: number, limits?: RunLimits): number[] =>
	piecesOf(observations, weight, decayOf(limits));

/** The accumulated mass of observations, each run-discounted. */
const effectiveMass = (observations: readonly Observation[], limits?: RunLimits): number =>
	massOf(observations, decayOf(limits));

/** A share below this is too thin to call a correspondence. */
const MIN_CORRESPONDENCE = 0.5;

/**
 * ONE coefficient per group. A row and its group are the SAME arithmetic: a row is
 * `1 - (1 - w)^items_of_that_row`, the group is `1 - (1 - w)^all_items`. So the
 * group is never smaller than its rows, and it is literally the sum of what they
 * observed — no hidden second coefficient.
 */
// ast: one matched NODE is a strong observation — a byte-identical body of a dozen
// nodes must read as (nearly) the same body, not as 40% evidence. The old 0.06
// capped even a perfect nine-node copy at ~0.43, so true twins were vetoed.
const GROUP_WEIGHT = Object.freeze({ signature: 0.2, ast: 0.25, structure: 0.12, controlFlow: 0.15 });

/** How much ONE match of this kind tells you that it is a duplicate. */
const RELIABILITY = Object.freeze({
	// A NAME is the weakest thing two functions can share: `key`, `value`, `type` are in
	// every body, so one name is one small observation and twenty of them still have to
	// be confirmed by types and by the return. A whole shared function name is worth
	// more, a single word of a name much less.
	function: 0.2,
	param: 0.1,
	prop: 0.06,
	// A type-position member (`{ id: string }`) is the same weak name signal as a value
	// property — its own kind only keeps it out of the value-property lane.
	"type-prop": 0.06,
	assign: 0.06,
	"var-decl": 0.08,
	return: 0.22,
	name: 0.15,
	node: 0.06,
	kind: 0.1,
	// A shared TEMPLATE is a distinctive construct (its static text is a
	// fingerprint), worth more than a shared call or member — a template
	// one-liner twin must read as a copy, not as coarse-shape noise.
	template: 0.22,
	effect: 0.2,
	flow: 0.1,
	subtree: 0.1,
	// Signature's own pieces: a shared parameter TYPE and a shared RETURN TYPE say
	// more than one shared name, and one shared WORD of a function name says less
	// than the whole name — two names can share `create` and be nothing alike.
	type: 0.18,
	returnType: 0.25,
	"name-word": 0.05,
	// A callback's parameter is a name the body introduces, not part of the interface:
	// `([key, value])` in a `map` says nothing about how the function is called.
	"callback-param": 0.04,
});

export { RELIABILITY, GROUP_WEIGHT };
export {
	coverageScore,
	correspondence,
	hasEnoughEvidence,
	weighed,
	percentOf,
	pieceWord,
	meanOf,
	runDiscount,
	runPieces,
	effectiveMass,
	MIN_CORRESPONDENCE,
};
export type { RunLimits };
