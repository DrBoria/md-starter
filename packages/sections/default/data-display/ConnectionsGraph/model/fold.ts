// ONE LINE PER (source, target, kind). The report sends an observed relation and
// a declared-only hint about the same pair as two separate edges, and drawing
// both put two parallel wires into one lane — a wall of near-identical lines. A
// pair is one wire: solid when any of its edges was observed, dashed only when it
// is declared and never observed, its numbers added up.

import type { GraphEdge } from "./layout/types";

// The identity of one wire: who, to whom, of what kind, and whether the
// architecture refuses it — a refused instance is a fact of its own, so it keeps
// its own wire (and its own dash) rather than hiding inside a working one.
const wireKeyOf = (e: GraphEdge): string => `${e.from}->${e.to}#${e.kind}#${e.broken === true ? "x" : "·"}`;

const instancesOf = (edges: readonly GraphEdge[]): number => edges.reduce((sum, e) => sum + (e.count ?? 1), 0);

// The one edge that stands for a group: the first observed member's shape (labels,
// detail of something that was actually seen), its numbers summed.
const wireOf = (group: readonly GraphEdge[]): GraphEdge => {
	const base = group[0];
	if (group.length === 1) return base;
	const observed = group.filter((e) => e.muted !== true);
	const counted = observed.length > 0 ? observed : group;
	const kinds = [...new Set(group.flatMap((e) => e.kinds ?? [e.kind]))];
	return { ...base, kinds, count: instancesOf(counted), muted: observed.length === 0 };
};

/**
 * Fold parallel edges into one wire per (source, target, kind): the layout, the
 * ribbons and the pills all count wires, and a reader counts wires too.
 */
export const foldEdges = (edges: readonly GraphEdge[]): GraphEdge[] => {
	const groups = new Map<string, GraphEdge[]>();
	for (const e of edges) {
		const key = wireKeyOf(e);
		groups.set(key, [...(groups.get(key) ?? []), e]);
	}
	return [...groups.values()].map(wireOf);
};
