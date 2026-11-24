// ── EVIDENCE, NOT SHARE ─────────────────────────────────────────────────────
//
// A share answers "how much of what I compared matched"; it says 100% for one
// matching item out of one, and a decision maker that reads shares is as sure
// about that as about fifty matching items out of fifty-five. Evidence answers a
// different question: "how sure am I, given what I compared, that this is a
// duplicate".
//
// Each matched item is one piece of evidence with a RELIABILITY: how much a
// single match of that kind tells you. Evidence accumulates like independent
// observations — `1 - (1 - w)^matched` — so it never reaches certainty from one
// item, and it keeps climbing with every further match.
//
// Everything here is DOMAIN-AGNOSTIC arithmetic: it never names a signal, a
// kind or a threshold. The reliability tables and the gate limits live in
// the domain packages that calibrate them.

import type { WeightedRow } from "./types.js";

/** Clamp a number into [0, 1]. */
const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));

/** `1 - (1 - w)^matched`: each further match adds LESS than the previous one. */
const saturate = (matched: number, weight: number): number => 1 - Math.pow(1 - clamp01(weight), Math.max(0, matched));

/** Independent pieces of evidence add up: `1 - Π(1 - e)`. */
const combine = (pieces: readonly number[]): number => clamp01(1 - pieces.reduce((rest, piece) => rest * (1 - clamp01(piece)), 1));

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
const coverageScore = (matchedWeight: number, totalWeight: number): number => (totalWeight > 0 ? clamp01(matchedWeight / totalWeight) : 0);

/**
 * The group's number, read straight off its rows: each row's confidence counted
 * as many times as it has items. A row with one item is one observation among
 * many, so a stack of `1 / 1` rows cannot outvote a single `20 / 20` one.
 */
const meanOf = (rows: readonly WeightedRow[]): number => {
	let weighted = 0;
	let weight = 0;
	for (const row of rows) {
		weighted += row.confidence * row.count;
		weight += row.count;
	}

	return weight === 0 ? 0 : clamp01(weighted / weight);
};

/** One group's confidence, weighted by how much the group matters overall. */
const weighed = (evidence: number, weight: number, groups: number): number => (weight > 0 ? 1 - Math.pow(1 - clamp01(evidence), weight * groups) : 0);

export { clamp01, saturate, combine, coverageScore, meanOf, weighed };
