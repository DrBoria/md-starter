"use strict";

import { EVIDENCE_LIMITS } from "./constants";

// ── EVIDENCE, NOT SHARE ─────────────────────────────────────────────────────
//
// A share answers "how much of what I compared matched"; it says 100% for one
// matching parameter out of one, and a decision maker that reads shares is as
// sure about that as about fifty matching AST nodes out of fifty-five. Evidence
// answers a different question: "how sure am I, given what I compared, that this
// is a duplicate".
//
// Each matched item is one piece of evidence with a RELIABILITY: how much a
// single match of that kind tells you. Evidence accumulates like independent
// observations — `1 - (1 - w)^matched` — so it never reaches certainty from one
// item, and it keeps climbing with every further match.
//
// Unmatched items are counter-evidence: the same evidence is scaled by how much
// of the compared material it actually covers (0.5 … 1).

const clamp01 = (x) => Math.max(0, Math.min(1, x));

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

/** 1 - (1 - w)^matched: each further match adds LESS than the previous one. */
const saturate = (matched, weight) => 1 - Math.pow(1 - clamp01(weight), Math.max(0, matched));

// ── WEIGHTED COVERAGE ──────────────────────────────────────────────────────
//
// The group's verdict is the share of the LARGER side's fact weight that the
// matched facts cover:
//
//   score(group) = Σ weight(matched facts) / Σ weight(facts of the larger side)
//
// Each fact is counted EXACTLY ONCE. A matched fact lands in the numerator; an
// unmatched fact only lengthens the denominator. There is no second "contra"
// set: the refutation is simply the uncovered part of the denominator, so a
// cheap, unmatched declaration can never outweigh a rare, matched call — it
// contributes its own small weight to the denominator, nothing more.
//
// `totalWeight` is the weight of the larger side's facts (what the pair could
// have covered); `matchedWeight` is what actually corresponded.
const coverageScore = (matchedWeight, totalWeight) => (totalWeight > 0 ? clamp01(matchedWeight / totalWeight) : 0);

/** Independent pieces of evidence add up: 1 - Π(1 - e). */
const combine = (pieces) => clamp01(1 - pieces.reduce((rest, piece) => rest * (1 - clamp01(piece)), 1));

/**
 * The group's number, read straight off its rows: each row's confidence counted
 * as many times as it has items. A row with one node is one observation among
 * many, so a stack of `1 / 1` rows cannot outvote a single `20 / 20` one.
 */
const meanOf = (rows) => {
	let weighted = 0;
	let weight = 0;
	for (const row of rows) {
		weighted += row.confidence * row.count;
		weight += row.count;
	}

	return weight === 0 ? 0 : clamp01(weighted / weight);
};

/**
 * A percent that can APPROACH 100 but never say it: evidence is asymptotic, so
 * `0.99999` prints `99.9`, not `100`.
 */
const percentOf = (value) => {
	const pct = clamp01(value) * 100;
	if (pct >= 99) return (Math.floor(pct * 10) / 10).toFixed(1);

	return String(Math.round(pct));
};

/** One group's confidence, weighted by how much the group matters overall. */
const weighed = (evidence, weight, groups) => (weight > 0 ? 1 - Math.pow(1 - clamp01(evidence), weight * groups) : 0);

/**
 * ── DISPLAY-ONLY: HOW MUCH OF A PIECE CORRESPONDS ──────────────────────────
 *
 * A share is a CAPTION, not a coefficient. It says `call · 60%` for the reader —
 * five calls against thirteen — and it NEVER feeds a score any more. Single-count
 * means the unmatched five are already contra observations; scaling the six
 * matched calls by 0.6 on top of that counted the same five facts twice.
 *
 * Kept for the report only:
 *   · 1.00 — the piece corresponds exactly; it prints no number (a 100% label on
 *            every row is noise);
 *   · 0.5…1 — it corresponds partly; the row states %;
 *   · below 0.5 — it hardly corresponds; the row is not drawn (see
 *            `MIN_CORRESPONDENCE`, read by the report's lane builders).
 */
const correspondence = (matched, total) => (total > 0 ? clamp01(matched / total) : 0);

/** Below this share a piece is not a correspondence worth DRAWING (report only). */
const MIN_CORRESPONDENCE = 0.5;

/** The caption a piece prints: its name alone at 100%, `name · NN%` when it differs. */
const pieceWord = (word, matched, total) => {
	const share = correspondence(matched, total);

	return share >= 1 ? word : `${word} · ${percentOf(share)}%`;
};

/**
 * DIVERSITY > QUANTITY: the k-th observation of the SAME kind in one contiguous
 * RUN counts for less than the one before it. A pile of five identical `var:const`
 * on adjacent lines is one habit, not five facts; two DIFFERENT kinds are worth
 * more than that pile. The decay is geometric so a long run stops contributing
 * instead of merely tapering, and a run that scatters across the body (a line
 * between each observation) resets to full weight.
 */
const runDiscount = (index, limits: any = {}) => Math.pow(limits.RUN_DECAY ?? EVIDENCE_LIMITS.RUN_DECAY, Math.max(0, index));

/**
 * One piece per observation, already discounted by its position in a run.
 *
 * An observation is a line/step number, or `{ position, form }`. A run is a stretch
 * of ADJACENT observations (gap ≤ 1) that share the same `form` — so a chain of
 * calls to DIFFERENT functions (`trim` → `toLowerCase` → `replace`) is not one habit
 * and keeps full weight, while five `var:const` on consecutive lines are discounted.
 * Returns `saturate(1, weight) × discount` per observation.
 */
const runPieces = (observations, weight, limits: any = {}) => {
	const one = saturate(1, weight);
	const normal = observations
		.map((observation) => (typeof observation === "number" ? { position: observation, form: null } : observation))
		.sort((a, b) => a.position - b.position);
	const pieces = [];
	let run = 0;
	let previous = null;
	for (const observation of normal) {
		const formChanged = previous !== null && previous.form !== null && observation.form !== null && previous.form !== observation.form;
		if (previous !== null && (observation.position - previous.position > 1 || formChanged)) run = 0;
		pieces.push(one * runDiscount(run, limits));
		run += 1;
		previous = observation;
	}

	return pieces;
};

export {  RELIABILITY, GROUP_WEIGHT, clamp01, saturate, coverageScore, combine, meanOf, weighed, percentOf, correspondence, MIN_CORRESPONDENCE, pieceWord, runDiscount, runPieces  };
