"use strict";

import { createStagedBound } from "@md-code/utils/algos";
import { matchName } from "./name";
import { matchStructure, structureScoreUpperBound } from "./structure";
import { matchStyles } from "./styles";
import { matchBehavior } from "./behavior";
import { matchA11y, tokensOf } from "./a11y";
import { applicableOf, clamp01, resolveThresholds, resolveWeights } from "../decision-maker";
import { GATE_LIMITS } from "../constants";
import { significantDomNodeCount } from "../evidence";

const restrictTo = (candidate, canon) => {
	const events = new Set(candidate.framework.events);
	const a11y = tokensOf(candidate, "a11y");
	const openProps = canon.framework.open ? [] : canon.framework.props || [];
	// An OPEN canonical (spread passthrough) imposes no component usages either:
	// the part's own usages are not evidence about the canonical's framework.
	const usages = canon.framework.open ? [] : canon.framework.usages || [];

	return {
		...canon,
		framework: {
			props: openProps,
			events: (canon.framework.events || []).filter((e) => events.has(e)),
			names: [],
			usages,
		},
		a11y: (canon.a11y || []).filter((t) => a11y.has(String(t).toLowerCase())),
	};
};

// ── CHEAPEST-FIRST, WITH A PROVEN CEILING ON STRUCTURE ──────────────────────
//
// Every group here costs microseconds per pair EXCEPT `structure`, which aligns
// two flattened DOM trees in O(n·m) and is more than half of the whole matching
// time on the md-starter tree. `structure` is also the only group whose score a
// caller can CEILING before running it: `alignTrees` scores `total / max(n, m)`
// with at most `min(n, m)` unit terms, so `score ≤ min(n, m) / max(n, m)` from
// the two list sizes alone (see `structureScoreUpperBound`).
//
// So the cheap groups run first and the pair is dropped as soon as
//   (Σ_computed w·s + w_structure·ceiling) / Σ_applicable w < floor
// where `floor = min(thresholds.error, thresholds.warn)` — the lowest confidence
// that can earn ANY tier. A dropped pair has confidence below that floor, so
// `decide` could not have reported it: this is the proof `@md-code/utils/algos`
// states once, and `matchSignalsReference` is the unpruned oracle the tests
// compare against.
//
// Applicability is mirrored exactly, not re-invented: `decide` zeroes the weight
// of a group that observed nothing, EXCEPT for a candidate of fewer than
// MIN_SIGNIFICANT_DOM_NODES nodes, where the denominators stay full on purpose
// (see `decide`). `applicableOf` is the very function `decide` calls.
const SIGNAL_ORDER = ["name", "a11y", "framework", "styles", "behavior", "structure"];

const matchSignals = (candidate, canon, ctx) => {
	const { canonNames, frameworkMatcher } = ctx || {};
	const target = candidate.partial ? restrictTo(candidate, canon) : canon;
	const weights = resolveWeights(ctx || {});
	const thresholds = resolveThresholds(ctx || {});
	const floor = Math.min(thresholds.error, thresholds.warn);
	const tooSmall = significantDomNodeCount(candidate.dom && candidate.dom.tree) < GATE_LIMITS.MIN_SIGNIFICANT_DOM_NODES;
	const inapplicable =
		!tooSmall && candidate.partial ? SIGNAL_ORDER.filter((key) => applicableOf(candidate)[key] === false) : [];
	const bound = createStagedBound({ weights, floor, inapplicable });
	if (!candidate.partial) bound.tighten("structure", structureScoreUpperBound(candidate, canon));
	const compute = {
		name: () => matchName(candidate, target, { canonNames }),
		a11y: () => matchA11y(candidate, target),
		framework: () => frameworkMatcher.matchFramework(candidate, target),
		styles: () => matchStyles(candidate, target),
		behavior: () => matchBehavior(candidate, target),
		structure: () => matchStructure(candidate, target),
	};
	const signals = {};
	for (const key of SIGNAL_ORDER) {
		const signal = compute[key]();
		signals[key] = signal;
		// `tooSmall` keeps a group's weight even when it observed nothing, exactly as
		// `decide` does; `clamp01` is the verdict's own clamp, so the bound sees what
		// the verdict would see.
		const applicable = tooSmall || signal.applicable !== false ? undefined : false;
		if (!bound.fold(key, { score: clamp01(signal.score), applicable })) return { pruned: true };
	}

	return { pruned: false, signals };
};

// The unpruned oracle: every group computed, whatever the bound would allow. Tests
// use it to prove that a pruned pair could not have been reported.
const matchSignalsReference = (candidate, canon, { canonNames, frameworkMatcher }) => {
	const target = candidate.partial ? restrictTo(candidate, canon) : canon;

	return {
		name: matchName(candidate, target, { canonNames }),
		structure: matchStructure(candidate, target),
		styles: matchStyles(candidate, target),
		behavior: matchBehavior(candidate, target),
		a11y: matchA11y(candidate, target),
		framework: frameworkMatcher.matchFramework(candidate, target),
	};
};

export { matchSignals, matchSignalsReference };
