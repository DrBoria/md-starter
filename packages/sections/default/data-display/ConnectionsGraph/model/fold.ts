// ONE LINE PER (source, target, kind) — refusal included. The report sends an
// observed relation, a declared-only hint about the same pair, and its refused
// instances as separate edges; drawing each put parallel wires into one lane — a
// wall of near-identical lines, and a `typeImport` next to a refused `typeImport`
// runs as the same pink pair. A pair is ONE wire: solid when any of its instances
// was observed, dashed `3 3` only when it is declared and never observed; the
// refused count does not fork the wire, it rides on the pill (`typeImport ×N · ✕b`).

import type { GraphEdge } from "./layout/types";

// The identity of one wire: who, to whom, of what kind. A refusal is a FACT ABOUT
// the pair, not another pair: it never forks the wire (see the pill, which counts
// them) — that fork is what drew two pink `typeImport` lines side by side.
const wireKeyOf = (e: GraphEdge): string => `${e.from}->${e.to}#${e.kind}`;

const instancesOf = (edges: readonly GraphEdge[]): number => edges.reduce((sum, e) => sum + (e.count ?? 1), 0);
const instancesOfOne = (e: GraphEdge): number => e.count ?? 1;

// The one edge that stands for a group: the first observed member's shape (labels,
// detail of something that was actually seen), its numbers summed.
const wireOf = (group: readonly GraphEdge[]): GraphEdge => {
	const observed = group.filter((e) => e.muted !== true);
	const base = observed[0] ?? group[0];
	const counted = observed.length > 0 ? observed : group;
	const refused = group.reduce((sum, e) => sum + (e.broken === true ? instancesOfOne(e) : 0), 0);
	if (group.length === 1 && refused === 0) return base;
	const kinds = [...new Set(group.flatMap((e) => e.kinds ?? [e.kind]))];
	return {
		...base,
		kinds,
		count: instancesOf(counted),
		muted: observed.length === 0,
		// Only a pair refused in EVERY instance keeps the refusal on the wire (its
		// dash); otherwise the count rides on the pill and the wire stays solid.
		broken: group.every((e) => e.broken === true) || undefined,
		refused,
	};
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
