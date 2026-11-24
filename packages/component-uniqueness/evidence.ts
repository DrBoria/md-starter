"use strict";

// ── THE COMPONENT DOMAIN'S EVIDENCE ─────────────────────────────────────────
//
// The ARITHMETIC is generic (`@md-code/utils/evidence`): how observations
// accumulate into mass and how a run of identical adjacent observations decays.
// What is domain-specific HERE is WHICH observations a component comparison
// produces: the DOM nodes that aligned, in document order, typed by their tag
// pair.
//
// The law this feeds: one or two repeating matched DOM nodes can never make a
// duplicate (or even a similar finding) — however perfectly they correspond.

import { effectiveMass, hasEnoughEvidence } from "@md-code/utils/evidence";
import type { Observation } from "@md-code/utils/evidence";

export { effectiveMass, hasEnoughEvidence };
export type { Observation };

/** What `matchStructure` reported: the aligned node pairs (tree mode) or a count. */
interface StructureEvidence {
	readonly nodes?: ReadonlyArray<{ left?: string; right?: string; leftLine?: number | null }>;
	readonly chainSize?: number;
	readonly similarity?: number;
}

/**
 * The aligned DOM nodes as observations, in document order. A tree-mode match
 * reports the pairs themselves (`nodes`); a partial match reports only their
 * count (`chainSize`). A chain count is the number of structurally aligned
 * elements we observed — we do NOT know their tag pair, so they are NOT one
 * repeating same-form habit: each aligned element is its own piece of evidence
 * (mass === chainSize). The MIN_EVIDENCE_PIECES gate still applies: a chain of
 * one or two elements is never enough.
 */
const structureObservations = (evidence: StructureEvidence | null | undefined): Observation[] => {
	const nodes = evidence && Array.isArray(evidence.nodes) ? evidence.nodes : null;
	if (nodes) {
		return nodes.map((node, at) => ({
			position: typeof node.leftLine === "number" ? node.leftLine : at,
			form: `${node.left ?? ""}>${node.right ?? ""}`,
		}));
	}
	const count = evidence && typeof evidence.chainSize === "number" ? evidence.chainSize : 0;

	return Array.from({ length: count }, (_, at) => ({ position: at, form: `structure:${at}` }));
};

/** The evidence MASS a component pair accumulated from its aligned DOM nodes. */
const structureMass = (evidence: StructureEvidence | null | undefined): number => effectiveMass(structureObservations(evidence));

/** Did `matchStructure` report any node data at all (so the mass is measurable)? */
const structureMeasured = (evidence: StructureEvidence | null | undefined): boolean =>
	!!evidence && (Array.isArray(evidence.nodes) || typeof evidence.chainSize === "number");

// ── SIGNIFICANT DOM SIZE ────────────────────────────────────────────────────
// Wrappers that render nothing of their own (fragment/children/text) do not make
// a component bigger: a component of two real elements cannot be a copy of
// anything.
const NON_NODE_TAGS = new Set(["fragment", "children", "text"]);

interface DomNode {
	readonly tag?: string;
	readonly children?: ReadonlyArray<DomNode>;
}

/** How many real (non-wrapper, non-text) DOM nodes the tree contains. */
const significantDomNodeCount = (tree: DomNode | null | undefined): number => {
	if (!tree) return 0;
	const own = NON_NODE_TAGS.has(String(tree.tag)) ? 0 : 1;

	return own + (tree.children ?? []).reduce((sum, child) => sum + significantDomNodeCount(child), 0);
};

export { structureObservations, structureMass, structureMeasured, significantDomNodeCount };
