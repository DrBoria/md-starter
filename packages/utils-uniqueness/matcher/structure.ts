"use strict";

import { STRUCTURAL_KINDS, EVIDENCE_LIMITS, isInterchangeable, baseKind } from "@md-code/utils-uniqueness/constants.js";
import { RELIABILITY, GROUP_WEIGHT, clamp01, coverageScore, runPieces } from "@md-code/utils-uniqueness/evidence.js";

// ---------------------------------------------------------------------------
// Group 2 — Structure.
//
// The question is HOW MANY, not "does it have": five calls against eight is a
// weaker match than five against five, and a body with one branch is not the
// shape of a body with three. Nothing here looks at the order (that is control
// flow), at the names, or at what the calls do.
//
// Counted per ROW: two calls written on one line are one structural block, the
// same block the page draws a lane for.
//
// WEIGHTED COVERAGE, every fact counted ONCE:
//   score = Σ weight(matched facts) / Σ weight(facts of the LARGER side)
// A matched construct fills the numerator; an unmatched one only lengthens the
// larger side's denominator (there is no separate contra set). Weight is
// `RELIABILITY[kind] × rarity(kind)`, run-discounted, so a rare matched `try`
// outweighs a pile of cheap declarations. Leftover facts pair with an
// INTERCHANGEABLE kind first — a rewrite is simply a matched fact.
// ---------------------------------------------------------------------------

const countsOf = (tree, out = new Map(), seen = new Set()) => {
	if (!tree) return out;
	if (STRUCTURAL_KINDS.has(tree.kind) && tree.start != null) {
		const key = `${tree.kind}\u0000${tree.start}`;
		if (!seen.has(key)) {
			seen.add(key);
			out.set(tree.kind, (out.get(tree.kind) ?? 0) + 1);
		}
	}
	for (const child of tree.children ?? []) countsOf(child, out, seen);

	return out;
};

// The SAME constructs countsOf counts, but with the line each sits on and its FORM
// (`call:map`, `var:const`) — so a run of IDENTICAL constructs on adjacent lines can
// be discounted (diversity > quantity) while a chain of different calls keeps full
// weight, and the page and the score still agree on which constructs exist.
const sitesOf = (tree, out = new Map(), seen = new Set()) => {
	if (!tree) return out;
	if (STRUCTURAL_KINDS.has(tree.kind) && tree.start != null) {
		const key = `${tree.kind}\u0000${tree.start}`;
		if (!seen.has(key)) {
			seen.add(key);
			const list = out.get(tree.kind) ?? [];
			list.push({ position: tree.start, form: `${tree.kind}:${tree.keyword ?? tree.label ?? ""}` });
			out.set(tree.kind, list);
		}
	}
	for (const child of tree.children ?? []) sitesOf(child, out, seen);

	return out;
};

// `sum(min) / sum(max)`: the share of the larger side the smaller one covers.
const countAgreement = (left, right) => {
	let shared = 0;
	let total = 0;
	for (const kind of new Set([...left.keys(), ...right.keys()])) {
		shared += Math.min(left.get(kind) ?? 0, right.get(kind) ?? 0);
		total += Math.max(left.get(kind) ?? 0, right.get(kind) ?? 0);
	}

	return { shared, total, score: total === 0 ? 0 : shared / total };
};

const sumOf = (pieces) => pieces.reduce((sum, piece) => sum + piece, 0);

// The side-effect KEYS of one side depend on that side only (and the same side is
// compared against every candidate), so the set is built once per side.
const effectsCache = new WeakMap();
const EMPTY_KEYS = new Set();
const effectsOf = (list) => {
	if (!list || list.length === 0) return EMPTY_KEYS;
	const cached = effectsCache.get(list);
	if (cached) return cached;
	const value = new Set(list.map((effect) => effect.key));
	effectsCache.set(list, value);

	return value;
};

// A candidate's structural sites depend only on its own tree, never on the pair
// it is scored in. `matchStructure` used to re-walk both trees for every pair
// (O(n²) walks); the sites and the per-kind counts are memoised per tree object.
const sitesCache = new WeakMap();
const countsCache = new WeakMap();
const sitesCached = (tree) => {
	if (!tree) return new Map();
	let value = sitesCache.get(tree);
	if (!value) {
		value = sitesOf(tree);
		sitesCache.set(tree, value);
	}

	return value;
};
const countsCached = (tree) => {
	if (!tree) return new Map();
	let value = countsCache.get(tree);
	if (!value) {
		value = countsOf(tree);
		countsCache.set(tree, value);
	}

	return value;
};

// The interchangeable partners of one structural kind, ascending — the list the
// leftover pairing walks instead of re-sorting both maps for every pair.
const partnerLists = new Map();
const partnersFor = (kind) => {
	let list = partnerLists.get(kind);
	if (!list) {
		const base = baseKind(kind);
		list = Array.from(STRUCTURAL_KINDS)
			.filter((other) => other !== kind && isInterchangeable(base, baseKind(other)))
			.sort();
		partnerLists.set(kind, list);
	}

	return list;
};

// WEIGHTED COVERAGE. Every structural fact is counted exactly once: a matched
// fact fills the numerator, an unmatched fact only lengthens the larger side's
// denominator. There is no separate "contra" set — the uncovered remainder of the
// denominator IS the refutation, so an unmatched cheap declaration can never sink
// a body whose rare facts matched. Leftover facts of a kind that exists on one
// side only are paired, k-th with k-th, against an INTERCHANGEABLE kind on the
// other side; such a rewrite is a MATCHED fact.
const matchStructure = (candidate, canon, opts: any = {}) => {
	const reliability: any = opts.reliability ?? {};
	const limits: any = opts.limits ?? {};
	const leftSites = sitesCached(candidate.tree);
	const rightSites = sitesCached(canon.tree);
	// The per-kind COUNTS are the same numbers `sitesCached` would produce
	// (`countsOf` and `sitesOf` dedupe on the same `(kind, start)` key), and they
	// are already memoised per tree: no Map is rebuilt per pair.
	const left = countsCached(candidate.tree);
	const right = countsCached(canon.tree);
	const leftEffects = effectsOf(candidate.sideEffects);
	const rightEffects = effectsOf(canon.sideEffects);
	const effectKeys = new Set([...leftEffects, ...rightEffects]);
	const effectsShared = [...leftEffects].filter((key) => rightEffects.has(key)).length;

	const kinds = [...new Set([...left.keys(), ...right.keys()])].sort();
	const total = kinds.reduce((sum, kind) => sum + (left.get(kind) ?? 0) + (right.get(kind) ?? 0), 0);
	const rarityFloor = limits.RARITY_FLOOR ?? EVIDENCE_LIMITS.RARITY_FLOOR;
	const raritySpread = limits.RARITY_SPREAD ?? EVIDENCE_LIMITS.RARITY_SPREAD;
	const rarityGain = limits.RARITY_GAIN ?? EVIDENCE_LIMITS.RARITY_GAIN;
	const frequencyOf = (kind) => (left.get(kind) ?? 0) + (right.get(kind) ?? 0);
	// A kind's rarity inside THIS pair: `total / frequency` (a `var` occurs often
	// and scores low, a `try` occurs once and scores up to the gain ceiling).
	const rarityOf = (kind) =>
		Math.max(rarityFloor, clamp01(total / Math.max(1, frequencyOf(kind)) / raritySpread) * rarityGain);
	const worth = (kind) => clamp01((reliability[kind] ?? RELIABILITY[kind] ?? GROUP_WEIGHT.structure) * rarityOf(kind));

	let matchedWeight = 0;
	let totalWeight = 0;
	let shared = 0;
	let rewriteMatched = 0;
	const leftoverLeft = new Map();
	const leftoverRight = new Map();

	for (const kind of kinds) {
		const l = left.get(kind) ?? 0;
		const r = right.get(kind) ?? 0;
		if (l + r === 0) continue;
		const weight = worth(kind);
		const matched = Math.min(l, r);
		shared += matched;
		if (matched > 0) {
			// The MATCHED facts of this kind: the smaller side's sites, run-discounted.
			const matchedSites = l <= r ? (leftSites.get(kind) ?? []) : (rightSites.get(kind) ?? []);
			matchedWeight += sumOf(runPieces(matchedSites.slice(0, matched), weight, limits));
		}
		// Every fact of the LARGER side is in the denominator; the matched ones are
		// covered, the rest are simply uncovered.
		const largeSites = l >= r ? (leftSites.get(kind) ?? []) : (rightSites.get(kind) ?? []);
		totalWeight += sumOf(runPieces(largeSites, weight, limits));
		if (l > r) leftoverLeft.set(kind, l - r);
		if (r > l) leftoverRight.set(kind, r - l);
	}

	// INTERCHANGEABLE PAIRING of leftovers: the k-th leftover of a kind on one side
	// pairs with the k-th leftover of an interchangeable kind on the other. A
	// rewrite is a MATCHED fact — credited to the numerator, never a refutation.
	const pairLeftovers = (from: Map<string, number>, to: Map<string, number>) => {
		for (const kind of [...from.keys()].sort()) {
			const count = from.get(kind) ?? 0;
			if (count <= 0) continue;
			// The partner LIST of a kind is the same for every pair — it is the shared
			// vocabulary, read once. `partnersFor` returns the interchangeable kinds in
			// ascending order, so "the first one that still has a leftover" is exactly
			// what scanning the sorted `to` entries found.
			const other = partnersFor(kind).find((candidateKind) => (to.get(candidateKind) ?? 0) > 0);
			if (other === undefined) continue;
			const otherCount = to.get(other) ?? 0;
			const pairs = Math.min(count, otherCount);
			matchedWeight += pairs * Math.min(worth(kind), worth(other));
			rewriteMatched += pairs;
			from.set(kind, count - pairs);
			to.set(other, otherCount - pairs);
		}
	};
	pairLeftovers(leftoverLeft, leftoverRight);
	pairLeftovers(leftoverRight, leftoverLeft);

	return {
		score: coverageScore(matchedWeight, totalWeight),
		evidence: {
			// A body with no structural kinds gave this group NOTHING to observe;
			// that is not counter-evidence, so the decision renormalizes it away.
			applicable: total > 0,
			// `structFacts` is the denominator's COUNT (Σ max per kind) — exactly the
			// number of construct lanes+stubs the report must draw.
			structShared: shared,
			structTotal: total,
			structFacts: kinds.reduce((sum, kind) => sum + Math.max(left.get(kind) ?? 0, right.get(kind) ?? 0), 0),
			matchedWeight: Math.round(matchedWeight * 1000) / 1000,
			totalWeight: Math.round(totalWeight * 1000) / 1000,
			rewriteSurplus: rewriteMatched,
			// Side effects are stated, not scored: this group answers "same shape?".
			candidateSideEffects: [...leftEffects],
			canonicalSideEffects: [...rightEffects],
			effectsShared,
			effectsTotal: effectKeys.size,
		},
	};
};

export { matchStructure, countsOf, countAgreement, sitesOf, sitesCached, countsCached };
