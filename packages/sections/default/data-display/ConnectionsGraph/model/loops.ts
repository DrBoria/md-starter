// The self-relation badges: a self-loop is a property of a node, not a place on
// the canvas, so it is written ON the box — WITH the label the edge carries. One
// badge per kind, the `who` labels merged across the edges that carry it.

import type { GraphEdge } from "./layout/types";

/** One self-relation badge: the kind, and the labels that go with it. */
type Loop = { kind: string; who: string[] };

// One kind's badge: the labels merged into the existing one, or a new badge.
const addKind = (list: Loop[], kind: string, who: readonly string[]): void => {
	const existing = list.find((l) => l.kind === kind);
	if (!existing) {
		list.push({ kind, who: [...who] });
		return;
	}
	for (const r of who) if (!existing.who.includes(r)) existing.who.push(r);
};

// One self-loop edge's badges: the edge label (if any).
const edgeLoops = (e: GraphEdge, list: Loop[]): void => {
	const who = e.label ? [e.label] : [];
	for (const kind of e.kinds ?? [e.kind]) addKind(list, kind, who);
};

// The badges per id: each kind once, its labels deduped.
const loopKindsOf = (edges: readonly GraphEdge[]): Map<string, Loop[]> => {
	const map = new Map<string, Loop[]>();
	for (const e of edges) {
		if (e.from !== e.to) continue;
		if (!map.has(e.from)) map.set(e.from, []);
		edgeLoops(e, map.get(e.from) ?? []);
	}
	return map;
};

export { loopKindsOf };
export type { Loop };
