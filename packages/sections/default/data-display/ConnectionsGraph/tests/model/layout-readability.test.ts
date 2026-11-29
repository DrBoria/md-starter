import { describe, it, expect } from "vitest";
import { buildGraph, edgeLines, COL, textOfPill } from "@md-code/sections/default/data-display/ConnectionsGraph/model/index";
import type { Box, GraphEdge, GraphNode } from "@md-code/sections/default/data-display/ConnectionsGraph/model/index";

// The canvas must stay readable: an arrow never crosses a box, and the labels are
// no longer one per arrow but ONE pill per (box, kind) — beside the box it belongs
// to, never on a box, never on another pill. These are the rules the ribbon layout
// exists to satisfy.

type Graph = ReturnType<typeof buildGraph>;

type Segment = [readonly [number, number], readonly [number, number]];

const hitsSegment = (seg: Segment, r: Box): boolean => {
	const xm = Math.min(seg[0][0], seg[1][0]) - 1.5;
	const xM = Math.max(seg[0][0], seg[1][0]) + 1.5;
	const ym = Math.min(seg[0][1], seg[1][1]) - 1.5;
	const yM = Math.max(seg[0][1], seg[1][1]) + 1.5;
	return xM > r.x && xm < r.x + r.w && yM > r.y && ym < r.y + r.h;
};

const hitsRect = (a: Box, b: Box): boolean => a.x + a.w > b.x && a.x < b.x + b.w && a.y + a.h > b.y && a.y < b.y + b.h;

const violations = (g: Graph): string[] => {
	const out: string[] = [];
	const pills: { text: string; rect: Box }[] = [];
	for (const l of g.links) {
		for (const [id, b] of g.positions) {
			for (let i = 0; i < l.points.length - 1; i += 1) {
				// Leaving the source box and entering the target box are the two
				// points ON a box; everything in between must stay outside.
				if (id === l.edge.from && i === 0) continue;
				if (id === l.edge.to && i === l.points.length - 2) continue;
				if (hitsSegment([l.points[i], l.points[i + 1]], b))
					out.push(`arrow ${l.edge.from}->${l.edge.to} crosses box ${id}`);
			}
		}
	}
	for (const p of g.pills) {
		const text = textOfPill(p);
		for (const b of g.positions.values()) if (hitsRect(p.rect, b)) out.push(`pill ${text} on a box`);
		for (const o of pills) if (hitsRect(p.rect, o.rect)) out.push(`pill ${text} on pill ${o.text}`);
		pills.push({ text, rect: p.rect });
	}
	return out;
};

describe("layout: pills and arrows never collide", () => {
	const n = (id: string): GraphNode => ({ id, label: id });

	it("keeps every pill off boxes and off other pills", () => {
		// One source, three targets, two actions each: the crowded case that used
		// to stack a label on every arrow.
		const nodes = ["store", "actions", "controller", "root", "test"].map(n);
		const scope = ["getRoot(…)", "getParent(…)", "get(…)", "global", "self.root", "parent.get(…)"];
		const edges: GraphEdge[] = [];
		for (const to of ["actions", "controller", "root"])
			edges.push({ from: "store", to, kind: "import", kinds: ["import"], via: [] });
		for (const to of ["actions", "controller"])
			edges.push({ from: "store", to, kind: "call", kinds: ["call"], via: scope });
		edges.push({ from: "actions", to: "controller", kind: "import", kinds: ["import"], via: [] });
		edges.push({ from: "root", to: "test", kind: "import", kinds: ["import"], via: [] });

		const g = buildGraph(nodes, edges);
		expect(violations(g)).toEqual([]);
		// One pill per (box, kind), and a ribbon per (box, side, kind, direction):
		// the picture can never have more labels than kinds — that is the point.
		expect(g.ribbons.length).toBeGreaterThan(0);
		const keys = new Set(g.pills.map((p) => `${p.box}|${p.kind}`));
		expect(keys.size).toBe(g.pills.length);
		expect(g.pills.length).toBeLessThan(g.ribbons.length);
	});

	it("writes the reach mechanisms into the label, with the `via` prefix measured", () => {
		const e: GraphEdge = { from: "a", to: "b", kind: "call", kinds: ["call"], via: ["getRoot(…)", "getParent(…)"] };
		const { kinds, via } = edgeLines(e);
		expect(kinds).toEqual(["call"]);
		expect(via[0].startsWith("via ")).toBe(true);
		// The prefix is part of the measured text, not added by the renderer.
		const widest = Math.max(...[...kinds, ...via].map((t) => t.length));
		expect(widest).toBe(via[0].length);
	});

	it("fits four columns into a canvas the panel can scale", () => {
		const nodes = ["a", "b", "c", "d"].map(n);
		const edges: GraphEdge[] = [
			{ from: "a", to: "b", kind: "import", kinds: ["import"] },
			{ from: "b", to: "c", kind: "import", kinds: ["import"] },
			{ from: "c", to: "d", kind: "import", kinds: ["import"] },
		];
		const g = buildGraph(nodes, edges);
		expect(g.width).toBeGreaterThan(3 * COL.width);
		expect(g.height).toBeGreaterThan(COL.row);
	});

	it("keeps every vertical lane inside the empty strip, however many kinds leave a box", () => {
		// A dozen ribbons from one plate used to walk the fixed 9px lane step past
		// the strip: the vertical run — and the arrowhead at its end — landed
		// UNDER the neighbouring plate. The lanes are spread inside the strip now.
		const nodes = ["src", "apps", "components"].map(n);
		const edges: GraphEdge[] = [];
		for (let i = 0; i < 12; i += 1) edges.push({ from: "src", to: "apps", kind: `k${i}`, kinds: [`k${i}`] });
		for (let i = 0; i < 12; i += 1) edges.push({ from: "src", to: "components", kind: `m${i}`, kinds: [`m${i}`] });

		const g = buildGraph(nodes, edges);
		expect(violations(g)).toEqual([]);
		// Both targets sit in the SAME column, so src owns 12 kinds to it — 12
		// ribbons, each with its own lane.
		expect(g.ribbons.filter((r) => r.box === "src")).toHaveLength(24);
	});
});

describe("layout: the tree of the central box", () => {
	const n = (id: string): GraphNode => ({ id, label: id });

	it("gives each (side, kind) ONE trunk and each target one horizontal branch", () => {
		const nodes = ["keep", "p", "q", "r", "far"].map(n);
		const edges: GraphEdge[] = [
			{ from: "keep", to: "p", kind: "import" },
			{ from: "keep", to: "q", kind: "import" },
			{ from: "keep", to: "r", kind: "import" },
			{ from: "p", to: "keep", kind: "call" },
			// A pair with no centre at either end has no tree to hang on.
			{ from: "q", to: "far", kind: "call" },
		];
		const g = buildGraph(nodes, edges, { centre: "keep" });
		// One trunk per (side, kind) at the centre — never one per pair.
		const seen = new Set(g.trunks.map((t) => `${t.side}|${t.kind}`));
		expect(seen.size).toBe(g.trunks.length);
		// The columns put one target on the centre's left and two on its right, so
		// the SAME kind has one trunk per side — never one trunk per pair.
		const imports = g.trunks.filter((t) => t.kind === "import");
		expect(imports.reduce((sum, t) => sum + t.count, 0)).toBe(3);
		// Branches: one per pair that touches the centre — never one per box pair.
		expect(g.links.length).toBe(4);
		for (const l of g.links) {
			expect(l.points[0][1]).toBe(l.points[1][1]);
			expect(l.inward).toBe(l.edge.to === "keep");
		}
		// Only the centre wears pills, and one per kind.
		expect(new Set(g.pills.map((p) => p.box))).toEqual(new Set(["keep"]));
		// The trunk spans the branches and starts on the centre's own port.
		for (const t of imports) {
			const ys = g.links.filter((l) => l.edge.kind === "import" && l.points[0][0] === t.x).map((l) => l.points[0][1]);
			expect(t.count).toBe(ys.length);
			expect(t.topY).toBeLessThanOrEqual(Math.min(...ys));
			expect(t.bottomY).toBeGreaterThanOrEqual(Math.max(...ys));
		}
	});

	it("starts every trunk on a stub at the centre's own edge, 20 px out, 14 px apart", () => {
		const nodes = ["keep", "a", "b", "c", "d", "e"].map(n);
		const edges: GraphEdge[] = [
			{ from: "keep", to: "a", kind: "import" },
			{ from: "keep", to: "b", kind: "import" },
			{ from: "keep", to: "c", kind: "call" },
			{ from: "keep", to: "d", kind: "read" },
		];
		const g = buildGraph(nodes, edges, { centre: "keep" });
		const box = g.positions.get("keep") as Box;
		const right = g.trunks.filter((t) => t.side === "right").sort((x, y) => x.x - y.x);
		expect(right.length).toBeGreaterThan(1);
		// 20 px off the box's edge, then 14 px between neighbours.
		right.forEach((t, i) => expect(Math.round(t.x - (box.x + box.w))).toBe(20 + i * 14));
		for (const t of g.trunks) {
			const edgeX = t.side === "right" ? box.x + box.w : box.x;
			// The stub is horizontal, leaves the EDGE, and meets the trunk's x.
			expect(t.stub).toBe(`M${edgeX},${Math.round(t.baseY) === t.baseY ? t.baseY : t.baseY} H${t.x}`);
			// The port is ON the box: a wire never begins above or beside it.
			expect(t.baseY).toBeGreaterThanOrEqual(box.y);
			expect(t.baseY).toBeLessThanOrEqual(box.y + box.h);
		}
	});

	it("keeps its branches off the boxes", () => {
		const nodes = ["keep", "a", "b", "c", "d", "e"].map(n);
		const edges: GraphEdge[] = ["a", "b", "c", "d", "e"].map((to) => ({ from: "keep", to, kind: "import" }));
		const g = buildGraph(nodes, edges, { centre: "keep" });
		for (const l of g.links) {
			for (const [id, b] of g.positions) {
				if (id === "keep" || id === l.edge.to) continue;
				expect(hitsSegment([l.points[0], l.points[1]], b)).toBe(false);
			}
		}
	});
});
