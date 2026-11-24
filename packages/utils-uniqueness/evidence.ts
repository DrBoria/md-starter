"use strict";

// ── THE FUNCTION DOMAIN'S EVIDENCE TABLES ───────────────────────────────────
//
// The ARITHMETIC (clamp, saturate, combine, weighted coverage, runs, mass,
// display) is generic and lives in `@md-code/utils/evidence`: it knows nothing
// about ASTs, signatures or control flow, so another domain can run the same
// maths on its own observations.
//
// What stays HERE is the CALIBRATION only this domain can make: how much one
// shared parameter, one shared node, one shared name is worth when deciding
// whether two FUNCTIONS are the same. A component domain calibrates DOM nodes.
//
// Re-exported under the same names from the same module, so every existing
// importer (`matcher/*`, `decision-maker`, `report/*`) keeps working without a
// path change.

export {
	clamp01,
	saturate,
	coverageScore,
	combine,
	meanOf,
	weighed,
	percentOf,
	correspondence,
	MIN_CORRESPONDENCE,
	pieceWord,
	runDiscount,
	runPieces,
	effectiveMass,
	hasEnoughEvidence,
} from "@md-code/utils/evidence";
export type { Observation, RunOptions } from "@md-code/utils/evidence";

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
