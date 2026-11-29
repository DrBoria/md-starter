// WHICH COLUMN a box sits in. Layers are derived from the EDGES, not from the
// declared tree depth: a node sits at `max(predecessor rank) + 1`, so every
// arrow spans exactly one column. Isolated nodes fall back to the tree depth so
// they still land somewhere sensible. A barycenter pass then puts each node
// near the average row of its predecessors.

import type { GraphNode, GraphEdge } from "./types";

// The declared tree depth of every node (parents that are drawn count).
export const computeDepths = (
	nodes: readonly GraphNode[],
): { depth: Map<string, number>; byId: Map<string, GraphNode> } => {
	const byId = new Map(nodes.map((n) => [n.id, n]));
	const depth = new Map<string, number>();
	const visiting = new Set<string>();

	const resolve = (id: string): number => {
		const known = depth.get(id);
		if (known != null) return known;
		if (visiting.has(id)) return 0;
		visiting.add(id);
		const node = byId.get(id);
		const parents = (node?.parents ?? []).filter((p) => byId.has(p));
		const d = parents.length ? Math.max(...parents.map(resolve)) + 1 : 0;
		visiting.delete(id);
		depth.set(id, d);
		return d;
	};

	for (const n of nodes) resolve(n.id);
	return { depth, byId };
};

// Rank by longest path over the drawn edges.
const ranksFromEdges = (nodes: readonly GraphNode[], edges: readonly GraphEdge[]): Map<string, number> => {
	const incoming = new Map<string, string[]>(nodes.map((n) => [n.id, []]));
	for (const e of edges) {
		if (e.from && e.to && e.from !== e.to && incoming.has(e.to)) incoming.get(e.to)?.push(e.from);
	}
	const { depth } = computeDepths(nodes);
	const rank = new Map<string, number>();
	const visiting = new Set<string>();

	const resolve = (id: string): number => {
		const known = rank.get(id);
		if (known != null) return known;
		if (visiting.has(id)) return 0;
		visiting.add(id);
		const preds = incoming.get(id) ?? [];
		const value = preds.length ? Math.max(...preds.map(resolve)) + 1 : (depth.get(id) ?? 0);
		visiting.delete(id);
		rank.set(id, value);
		return value;
	};

	for (const n of nodes) resolve(n.id);

	const min = Math.min(...rank.values());
	if (min > 0) for (const [k, v] of rank) rank.set(k, v - min);
	return rank;
};

// The predecessors of each node, for the barycenter pass.
const neighboursOf = (edges: readonly GraphEdge[]): Map<string, string[]> => {
	const neighbours = new Map<string, string[]>();
	for (const { from, to } of edges) {
		if (!from || !to || from === to) continue;
		if (!neighbours.has(to)) neighbours.set(to, []);
		neighbours.get(to)?.push(from);
	}
	return neighbours;
};

// One barycenter pass over one column: sort by the average row of predecessors.
const orderColumn = (list: GraphNode[], neighbours: Map<string, string[]>): void => {
	const indexOf = new Map(list.map((n, i) => [n.id, i]));
	const bary = (n: GraphNode): number => {
		const rows = (neighbours.get(n.id) ?? []).map((p) => indexOf.get(p)).filter((v): v is number => v != null);
		return rows.length ? rows.reduce((s, v) => s + v, 0) / rows.length : (indexOf.get(n.id) ?? 0);
	};
	list.sort((a, b) => bary(a) - bary(b));
};

// Barycenter passes: put each node near the average row of its predecessors.
const orderColumns = (columns: Map<number, GraphNode[]>, edges: readonly GraphEdge[]): Map<number, GraphNode[]> => {
	const neighbours = neighboursOf(edges);
	for (let pass = 0; pass < 3; pass += 1) {
		for (const [, list] of [...columns].sort((a, b) => a[0] - b[0])) orderColumn(list, neighbours);
	}
	return columns;
};

// The columns of boxes, ranked by the edges and ordered by barycenter.
export const columnsOf = (
	nodes: readonly GraphNode[],
	edges: readonly GraphEdge[],
): { columns: Map<number, GraphNode[]>; rank: Map<string, number> } => {
	const rank = ranksFromEdges(nodes, edges);
	// A consumer that knows the layering wins: its hint replaces the derived rank.
	for (const n of nodes) if (n.column != null) rank.set(n.id, Math.max(0, Math.round(n.column)));
	const columns = new Map<number, GraphNode[]>();
	for (const n of nodes) {
		const r = rank.get(n.id) ?? 0;
		if (!columns.has(r)) columns.set(r, []);
		columns.get(r)?.push(n);
	}
	for (const list of columns.values()) list.sort((a, b) => a.id.localeCompare(b.id));
	orderColumns(columns, edges);
	return { columns, rank };
};
