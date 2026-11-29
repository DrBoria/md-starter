import { describe, it, expect } from "vitest";
import { buildGraph } from "@md-code/sections/default/data-display/ConnectionsGraph/model/index";
import { openScale, startOf } from "@md-code/sections/default/data-display/ConnectionsGraph/board/useZoomPan";
import { edgeLines } from "@md-code/sections/default/data-display/ConnectionsGraph/model/layout/edge-lines";
import type {
	Box,
	GraphEdge,
	GraphNode,
} from "@md-code/sections/default/data-display/ConnectionsGraph/model/index";

// A consumer may know the layering itself (`column`): the selected thing in the
// middle, who uses it on the left, what it uses on the right. Then every arrow
// runs between NEIGHBOURING columns — through the empty strip, not through a lane
// above or below the band — so the canvas is as tall as the rows and not as tall
// as the arrows. Without the hint nothing changes (the columns come from edges).

const node = (id: string, column?: number): GraphNode => ({
	id,
	label: id,
	...(column == null ? {} : { column }),
});

const edge = (from: string, to: string): GraphEdge => ({ from, to, kind: "import" });

const layers = (): { nodes: GraphNode[]; edges: GraphEdge[] } => ({
	nodes: [node("usesA", 0), node("usesB", 0), node("subject", 1), node("targetC", 2)],
	edges: [edge("usesA", "subject"), edge("usesB", "subject"), edge("subject", "targetC")],
});

const boxOf = (graph: ReturnType<typeof buildGraph>, id: string): Box => graph.positions.get(id) as Box;

const bandTop = (graph: ReturnType<typeof buildGraph>): number =>
	Math.min(...[...graph.positions.values()].map((b) => b.y));

const bandBottom = (graph: ReturnType<typeof buildGraph>): number =>
	Math.max(...[...graph.positions.values()].map((b) => b.y + b.h));

describe("a consumer's column hint", () => {
	it("puts each box in the column it named", () => {
		const { nodes, edges } = layers();
		const graph = buildGraph(nodes, edges);
		expect(boxOf(graph, "subject").x).toBeGreaterThan(boxOf(graph, "usesA").x);
		expect(boxOf(graph, "targetC").x).toBeGreaterThan(boxOf(graph, "subject").x);
		expect(boxOf(graph, "usesA").x).toBe(boxOf(graph, "usesB").x);
	});

	it("keeps every arrow inside the band: no lane above or below the rows", () => {
		const { nodes, edges } = layers();
		const graph = buildGraph(nodes, edges);
		const top = bandTop(graph);
		const bottom = bandBottom(graph);
		expect(graph.links).toHaveLength(3);
		for (const link of graph.links) expect(Math.min(...link.points.map((p) => p[1]))).toBeGreaterThanOrEqual(top - 1);
		for (const link of graph.links) expect(Math.max(...link.points.map((p) => p[1]))).toBeLessThanOrEqual(bottom + 1);
	});

	it("derives the columns from the edges when no box carries a hint", () => {
		const graph = buildGraph([node("a"), node("b"), node("c")], [edge("a", "b"), edge("b", "c")]);
		expect(boxOf(graph, "b").x).toBeGreaterThan(boxOf(graph, "a").x);
		expect(boxOf(graph, "c").x).toBeGreaterThan(boxOf(graph, "b").x);
	});

	it("keeps a two-way pair in the strip between its two columns", () => {
		const nodes = [node("left", 0), node("centre", 1), node("right", 2)];
		const edges = [edge("left", "centre"), edge("centre", "left"), edge("centre", "right")];
		const graph = buildGraph(nodes, edges);
		const left = boxOf(graph, "left");
		const right = boxOf(graph, "right");
		expect(graph.links).toHaveLength(3);
		// Every vertical run sits in one of the two strips, never over a box: the
		// middle points of a gap arrow are the two lane corners.
		for (const link of graph.links) {
			expect(link.points[1][0]).toBeGreaterThan(left.x + left.w - 1);
			expect(link.points[1][0]).toBeLessThan(right.x);
			expect(link.points[2][0]).toBeGreaterThan(left.x + left.w - 1);
			expect(link.points[2][0]).toBeLessThan(right.x);
		}
		// And so does every pill: the kind's label is beside the box it belongs to.
		for (const ribbon of graph.ribbons) {
			expect(ribbon.pill.x).toBeGreaterThanOrEqual(left.x);
			expect(ribbon.pill.x + ribbon.pill.w).toBeLessThanOrEqual(right.x + right.w);
		}
	});
});

// A hinted box is as tall as its own text: many arrows pack INSIDE it instead of
// stretching it into an empty rectangle (the report's side columns).
const targets = (n: number): string[] => Array.from({ length: n }, (_, i) => `t${i}`);

const star = (column?: number): ReturnType<typeof buildGraph> =>
	buildGraph(
		[node("hub", column), ...targets(12).map((id) => node(id, column == null ? undefined : 2))],
		targets(12).map((id) => edge("hub", id)),
	);

describe("a hinted box's height", () => {
	it("stays its own text height however many arrows leave it", () => {
		const graph = star(1);
		expect(boxOf(graph, "hub").h).toBeLessThanOrEqual(120);
	});
	it("still grows for ports without the hint", () => {
		expect(boxOf(star(undefined), "hub").h).toBeGreaterThan(160);
	});
});

// Hinted columns share their rows: the first box of every column is on one line, so
// the selected box is at the top of the drawing instead of half way down it.
describe("the rows of a hinted drawing", () => {
	it("starts every column on the same line", () => {
		const { nodes, edges } = layers();
		const graph = buildGraph(nodes, edges);
		expect(boxOf(graph, "usesA").y).toBe(boxOf(graph, "subject").y);
		expect(boxOf(graph, "subject").y).toBe(boxOf(graph, "targetC").y);
	});
	it("leaves the old stacking without the hint", () => {
		const { nodes, edges } = layers();
		const plain = nodes.map((n) => ({ id: n.id, label: n.label }));
		expect(bandTop(buildGraph(plain, edges))).toBeLessThan(boxOf(buildGraph(plain, edges), "subject").y);
	});
});

// The opening view: readable, and at the drawing's LEFT-TOP corner when it overflows.
describe("the opening view", () => {
	const fit = { w: 1200, h: 800 };
	const box = { w: 1200, h: 800 };

	it("opens at 100% when the drawing is narrow", () => {
		expect(openScale({ box, fit, fullW: 1200 })).toBe(1);
	});
	it("shows the whole width when that is still at least half size", () => {
		expect(openScale({ box, fit, fullW: 2400 })).toBe(0.5);
	});
	it("opens at 100% and scrolls when the width would shrink below half", () => {
		expect(openScale({ box, fit, fullW: 4800 })).toBe(1);
	});
	it("keeps the whole drawing for `start: fit`", () => {
		expect(openScale({ box, fit, fullW: 4800, start: "fit" })).toBe(1);
		expect(startOf({ s: 1, fit, fullW: 4800, fullH: 8000 })).toEqual({ s: 1, x: 0, y: 0 });
	});
	it("centres only the axes that fit", () => {
		expect(startOf({ s: 1, fit, fullW: 600, fullH: 8000 })).toEqual({ s: 1, x: -300, y: 0 });
	});
});

// The number on a pill is the places the scan SAW: a declared-only rule has none.
describe("the count on an arrow", () => {
	it("prints the number of places", () => {
		expect(edgeLines({ from: "a", to: "b", kind: "read", count: 7 }).kinds).toEqual(["read ×7"]);
	});
	it("prints no number at all for zero", () => {
		expect(edgeLines({ from: "a", to: "b", kind: "read", count: 0 }).kinds).toEqual(["read"]);
	});
});
