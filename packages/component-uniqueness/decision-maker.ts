"use strict";

import { tokensOf } from "./matcher/a11y";
import { NON_SEMANTIC_TAGS } from "./normalize/dom.js";
import { DUPLICATE_GATES, GATE_LIMITS, SIMILAR_GATES, VETO } from "./constants";
import { hasEnoughEvidence, significantDomNodeCount, structureMass, structureMeasured } from "./evidence";

const DEFAULT_WEIGHTS = {
	name: 0.1,
	structure: 0.4,
	styles: 0.15,
	behavior: 0.15,
	a11y: 0.1,
	framework: 0.1,
};

const DEFAULT_THRESHOLDS = {
	error: 0.4,
	warn: 0.2,
};

const clamp01 = (x) => Math.max(0, Math.min(1, x));

const resolveWeights = (opts) => {
	const w = (opts && opts.weights) || {};
	return {
		name: w.name ?? DEFAULT_WEIGHTS.name,
		structure: w.structure ?? DEFAULT_WEIGHTS.structure,
		styles: w.styles ?? DEFAULT_WEIGHTS.styles,
		behavior: w.behavior ?? DEFAULT_WEIGHTS.behavior,
		a11y: w.a11y ?? DEFAULT_WEIGHTS.a11y,
		framework: w.framework ?? DEFAULT_WEIGHTS.framework,
	};
};

const resolveThresholds = (opts) => {
	const t = (opts && opts.thresholds) || {};
	return {
		error: t.error ?? DEFAULT_THRESHOLDS.error,
		warn: t.warn ?? DEFAULT_THRESHOLDS.warn,
	};
};

const applicableOf = (candidate) => ({
	name: false,
	behavior: candidate.framework.events.length > 0,
	a11y: tokensOf(candidate, "a11y").size > 0,
	structure:
		!!candidate.dom.tree &&
		(Object.keys(candidate.dom.tree.css).length > 0 || !NON_SEMANTIC_TAGS.has(candidate.dom.tree.tag)),
	styles: !!candidate.dom.tree,
	framework: candidate.framework.props.length > 0 || candidate.framework.events.length > 0,
});

const applicableWeights = (weights, applicable) =>
	Object.fromEntries(Object.entries(weights).map(([key, w]) => [key, applicable[key] === false ? 0 : w]));

const decide = (candidate, canon, ctx) => {
	const o: any = ctx || {};
	const flagged = Object.fromEntries(
		Object.entries(o.signals || {})
			.filter(([, s]: [string, any]) => s && s.applicable === false)
			.map(([key]) => [key, false]),
	);
	// A candidate of two real DOM nodes (a single span, a lone div) cannot be a
	// copy of a component. For it the denominators stay FULL: zeroing the groups
	// it has no signal for would renormalize the two remaining groups up to 1 and
	// inflate a two-node match into a verdict. Keeping their weights means the
	// missing evidence is scored as missing, not redistributed.
	const significantNodes = significantDomNodeCount(candidate.dom && candidate.dom.tree);
	const tooSmall = significantNodes < GATE_LIMITS.MIN_SIGNIFICANT_DOM_NODES;
	const applicable = tooSmall ? {} : { ...(candidate.partial ? applicableOf(candidate) : {}), ...flagged };
	const weights: any = applicableWeights(resolveWeights(o), applicable);
	const thresholds = resolveThresholds(o);

	const signals: any = {};
	for (const key of ["name", "structure", "styles", "behavior", "a11y", "framework"]) {
		const s = o.signals && o.signals[key];
		signals[key] = { score: s ? clamp01(s.score) : 0, evidence: s && s.evidence ? s.evidence : {} };
	}

	const totalW =
		weights.name + weights.structure + weights.styles + weights.behavior + weights.a11y + weights.framework;
	const weighted =
		weights.name * signals.name.score +
		weights.structure * signals.structure.score +
		weights.styles * signals.styles.score +
		weights.behavior * signals.behavior.score +
		weights.a11y * signals.a11y.score +
		weights.framework * signals.framework.score;
	const confidence = totalW === 0 ? 0 : clamp01(weighted / totalW);

	let isError = false;
	let tier = null;
	// WHY a pair did not reach a tier: the report prints one sentence per gate.
	// The law — evidence MASS, not share — is enforced here: a pair backed by one
	// or two repeating matched DOM nodes gets no verdict at all, and a component
	// of two real nodes can never be an error.
	const structureEvidence = signals.structure.evidence || {};
	const mass = structureMass(structureEvidence);
	const vetoes = [];
	if (tooSmall) vetoes.push(VETO.SmallDom);
	if (structureMeasured(structureEvidence) && !hasEnoughEvidence(mass, GATE_LIMITS.MIN_EVIDENCE_PIECES))
		vetoes.push(VETO.ThinEvidence);
	const canDuplicate = !vetoes.some((veto) => DUPLICATE_GATES.includes(veto));
	const canBeSimilar = !vetoes.some((veto) => SIMILAR_GATES.includes(veto));
	// When the two thresholds are equal every finding that passes IS an error.
	const equalThresholds = thresholds.error === thresholds.warn;
	const demoted = () => (equalThresholds ? "error" : confidence >= thresholds.warn && canBeSimilar ? "warn" : null);
	if (confidence >= thresholds.error && (equalThresholds || canDuplicate)) {
		isError = true;
		tier = "error";
	} else if (!equalThresholds && confidence >= thresholds.warn && canBeSimilar) {
		tier = "warn";
	}

	// A duplicate is the SAME component, not two components that happen to share
	// a design system. When the structure signal is applicable but its tree
	// coverage is weak (less than half of the larger tree corresponds), shared
	// styles / behavior / a11y must not carry the pair to a duplicate verdict:
	// pixel-identical widgets that announce different things, or filter panels
	// with different contents, are similar at most.
	const structureWeak =
		o.signals &&
		o.signals.structure &&
		o.signals.structure.applicable !== false &&
		typeof structureEvidence.similarity === "number" &&
		structureEvidence.similarity < 0.5;
	if (isError && structureWeak) {
		isError = false;
		tier = demoted();
	}

	// Two widgets that ANNOUNCE different things are not the same component,
	// however identical they look: a collapse toggle (aria-pressed) and a menu
	// disclosure (aria-expanded + aria-controls) with different accessible names
	// serve different purposes. When both sides carry explicit accessibility
	// markup and the semantic announcement comparison is weak, the pair is at
	// most similar — shared pixels do not overrule a different screen-reader
	// contract.
	const a11yEvidence = signals.a11y.evidence || {};
	const a11yContradicts =
		a11yEvidence.form === "semantic" &&
		Array.isArray(a11yEvidence.candidateAnnouncements) &&
		a11yEvidence.candidateAnnouncements.length > 0 &&
		Array.isArray(a11yEvidence.canonicalAnnouncements) &&
		a11yEvidence.canonicalAnnouncements.length > 0 &&
		(a11yEvidence.a11ySimilarity ?? 1) < 0.5;
	if (isError && a11yContradicts) {
		isError = false;
		tier = demoted();
	}

	const parts = ["name", "structure", "styles", "behavior", "a11y", "framework"].map(
		(key) => `${key} ${signals[key].score.toFixed(2)}`,
	);
	const reason = `confidence ${confidence.toFixed(2)} (${parts.join(", ")})`;

	return {
		isError,
		confidence,
		tier,
		reason,
		signals,
		thresholds,
		weights,
		vetoes,
		// The DOM evidence mass the gate read (see ./evidence).
		mass,
	};
};

const nodeCount = (node) => (node ? 1 + (node.children || []).reduce((sum, child) => sum + nodeCount(child), 0) : 0);

const tagCount = (match) => nodeCount(match.canon.dom && match.canon.dom.tree);

const bestOf = (matches) =>
	[...matches].sort(
		(a, b) =>
			b.decision.confidence - a.decision.confidence ||
			tagCount(a) - tagCount(b) ||
			a.canon.name.localeCompare(b.canon.name),
	)[0] || null;

export {
	decide,
	bestOf,
	resolveWeights,
	resolveThresholds,
	clamp01,
	applicableOf,
	DEFAULT_WEIGHTS,
	DEFAULT_THRESHOLDS,
};
