"use strict";

// The matcher's raw output: for every entity pair it emits a *candidate* of one
// of two kinds, carrying only raw geometry (no scoring, no tier):
//
//   subset       — one shape is fully contained in the other (B ⊆ A, |A| > |B|).
//                  The decision-maker later names the larger one `parent` and the
//                  smaller one `child`.
//   intersection — comparable sizes (|A| ≈ |B|) with a large shared core
//                  (|A ∩ B| big relative to the smaller shape). The core counts
//                  only names that AGREE ON THE CANONICAL TYPE: a field cannot be
//                  extracted for two different types, so "same name, different
//                  type" is never extraction support.
//
// rawMetrics is always { jaccard, overlap, sizeDiff } so a downstream decision is
// explainable from the geometry alone.

import { DEFAULT_TUNING } from "@md-code/entities-uniqueness/tuning.js";
import { sameSymbol } from "@md-code/entities-uniqueness/filter/same-symbol.js";
import { entityNameSet, ignoredOf, sharedTypeNames } from "./properties";
import { blocksFor, pairCounts } from "./blocking";

const round = (n) => Math.round(n * 1000) / 1000;

const rawMetrics = (A, B) => {
	let inter = 0;
	for (const x of A) if (B.has(x)) inter += 1;
	const union = A.size + B.size - inter;
	const jaccard = union === 0 ? 0 : inter / union;
	const min = Math.min(A.size, B.size);
	const overlap = min === 0 ? 0 : inter / min;

	return { jaccard: round(jaccard), overlap: round(overlap), sizeDiff: Math.abs(A.size - B.size), inter, union };
};

// True when `small` is a strict subset of `big` (every name present, and smaller).
const isSubset = (small, big) => {
	if (small.size === 0 || small.size >= big.size) return false;
	for (const x of small) if (!big.has(x)) return false;

	return true;
};

// The BRUTE FORCE reference: every unordered pair, kept as the oracle the
// blocked pass below is tested against on small inputs.
const findCandidatesReference = (entities, opts: any = {}) => {
	const T = { ...DEFAULT_TUNING.candidates, ...((opts.tuning || {}).candidates || {}) };
	const ignored = ignoredOf(opts.ignoredMembers);
	const out = [];
	for (let i = 0; i < entities.length; i += 1) {
		for (let j = i + 1; j < entities.length; j += 1) {
			const a = entities[i];
			const b = entities[j];
			if (a.sourceFile === b.sourceFile && a.name === b.name) continue;
			// The facts path bypasses the filter registry, so the same-declaration
			// guard lives here too: one type under two names is usage, not a candidate.
			if (sameSymbol(a, b)) continue;
			const A = entityNameSet(a, ignored);
			const B = entityNameSet(b, ignored);
			const m = rawMetrics(A, B);
			// subset: one shape fully contained in the other (strictly smaller side
			// must still carry at least subsetMinFields names to count as a shape).
			if (isSubset(A, B) && A.size >= T.subsetMinFields) {
				out.push({ a, b, kind: "subset", rawMetrics: m });
				continue;
			}
			if (isSubset(B, A) && B.size >= T.subsetMinFields) {
				out.push({ a, b, kind: "subset", rawMetrics: m });
				continue;
			}
			// intersection: comparable sizes with a large shared core. The core counts
			// only names that AGREE ON THE CANONICAL TYPE — a field cannot be extracted
			// for two different types — so the name-only geometry is a precondition and
			// at least one type-agreeing shared property must remain; a pair whose
			// shared names all disagree on type is never an extraction candidate.
			if (
				m.sizeDiff <= T.intersectionMaxSizeDiff &&
				m.overlap >= T.intersectionMinOverlap &&
				m.inter >= T.intersectionMinShared
			) {
				const { same } = sharedTypeNames(a, b, ignored);
				if (same.length > 0) out.push({ a, b, kind: "intersection", rawMetrics: m });
			}
		}
	}

	return out;
};

// The blocked pass: the same candidates as `findCandidatesReference` (the same
// predicates, evaluated on the same sets), enumerated from a join over shared
// property names instead of the double loop. Both candidate kinds need at least
// two shared names, so the join — restricted to pairs sharing >= 2 — reaches
// every candidate, and the order is the reference's (i, j) order.
const findCandidates = (entities, opts: any = {}) => {
	const T = { ...DEFAULT_TUNING.candidates, ...((opts.tuning || {}).candidates || {}) };
	const ignored = ignoredOf(opts.ignoredMembers);
	const n = entities.length;
	const out = [];
	if (n < 2) return out;
	// A subset needs |smaller| >= subsetMinFields names; an intersection needs
	// inter >= intersectionMinShared. Both are met by any pair sharing at least
	// the smaller of the two.
	const minShared = Math.max(1, Math.min(T.subsetMinFields, T.intersectionMinShared));
	const { blocks } = blocksFor(entities, opts.ignoredMembers);
	const counts = pairCounts(entities, blocks);
	const keys = [];
	counts.forEach((entry, key) => {
		if (entry.p >= minShared) keys.push(key);
	});
	keys.sort((x, y) => x - y);
	for (const key of keys) {
		const i = Math.floor(key / n);
		const j = key % n;
		const a = entities[i];
		const b = entities[j];
		if (a.sourceFile === b.sourceFile && a.name === b.name) continue;
		// The facts path bypasses the filter registry, so the same-declaration
		// guard lives here too: one type under two names is usage, not a candidate.
		if (sameSymbol(a, b)) continue;
		const A = entityNameSet(a, ignored);
		const B = entityNameSet(b, ignored);
		const m = rawMetrics(A, B);
		if (isSubset(A, B) && A.size >= T.subsetMinFields) {
			out.push({ a, b, kind: "subset", rawMetrics: m });
			continue;
		}
		if (isSubset(B, A) && B.size >= T.subsetMinFields) {
			out.push({ a, b, kind: "subset", rawMetrics: m });
			continue;
		}
		if (
			m.sizeDiff <= T.intersectionMaxSizeDiff &&
			m.overlap >= T.intersectionMinOverlap &&
			m.inter >= T.intersectionMinShared
		) {
			const { same } = sharedTypeNames(a, b, ignored);
			if (same.length > 0) out.push({ a, b, kind: "intersection", rawMetrics: m });
		}
	}

	return out;
};

export { findCandidates, findCandidatesReference };
