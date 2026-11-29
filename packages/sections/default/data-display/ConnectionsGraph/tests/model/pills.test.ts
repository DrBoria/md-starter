import { describe, it, expect } from "vitest";
import {
	buildGraph,
	seatsOfPill,
	targetsOf,
	textOfPill,
} from "@md-code/sections/default/data-display/ConnectionsGraph/model/index";
import type { Box, GraphEdge, GraphNode } from "@md-code/sections/default/data-display/ConnectionsGraph/model/index";

// THE PILLS. One kind at one box is ONE label — `import ×117` — however many
// arrows, directions and sides it has. These tests pin that: one pill per
// (box, kind), the directions summed, the side of the heavier direction, and a
// stack that stays inside the box's own height.

const node = (id: string, column?: number): GraphNode => ({ id, label: id, ...(column == null ? {} : { column }) });

const edge = (from: string, to: string, kind: string, over: Partial<GraphEdge> = {}): GraphEdge => ({
	from,
	to,
	kind,
	kinds: [kind],
	...over,
});

const targets = (n: number): string[] => Array.from({ length: n }, (_, i) => `t${i}`);

const g = (): ReturnType<typeof buildGraph> => {
	const nodes = [node("atom", 1), ...targets(3).map((id) => node(id, 2)), node("user", 0)];
	const edges = [
		...targets(3).map((id) => edge("atom", id, "typeImport", { count: 4 })),
		edge("atom", "user", "import"),
		edge("user", "atom", "read"),
	];
	return buildGraph(nodes, edges, { kindOrder: ["import", "read", "typeImport"] });
};

const boxOf = (graph: ReturnType<typeof buildGraph>, id: string): Box =>
	graph.positions.get(id) ?? { x: 0, y: 0, w: 0, h: 0 };

describe("pills: one per box and kind", () => {
	it("gives atom three pills, not five: one per kind, both directions in one", () => {
		const pills = g().pills.filter((p) => p.box === "atom");
		expect(pills.map((p) => p.kind)).toEqual(["import", "read", "typeImport"]);
		expect(new Set(pills.map((p) => `${p.box}|${p.kind}`)).size).toBe(pills.length);
		expect(textOfPill(pills.find((p) => p.kind === "import")!)).toBe("import ×1");
		expect(textOfPill(pills.find((p) => p.kind === "read")!)).toBe("read ×1");
	});

	it("adds both directions of one kind into ONE pill", () => {
		const nodes = [node("a", 0), node("b", 1), node("c", 1)];
		const edges = [
			edge("b", "a", "import"),
			edge("b", "c", "import", { count: 4 }),
			edge("a", "b", "import", { count: 2 }),
		];
		const graph = buildGraph(nodes, edges);
		const ofB = graph.pills.filter((p) => p.box === "b" && p.kind === "import");
		expect(ofB).toHaveLength(1);
		expect(textOfPill(ofB[0])).toBe("import ×7");
		expect(seatsOfPill(ofB[0])).toHaveLength(3);
	});

	it("prints the pill to the right of a box whose instances mostly leave", () => {
		// Five instances leave `b` to the right, one enters it from the left.
		const nodes = [node("b", 1), node("l", 0), node("r", 2), node("r2", 2)];
		const edges = [
			edge("l", "b", "import"),
			edge("b", "r", "import", { count: 3 }),
			edge("b", "r2", "import", { count: 2 }),
		];
		const graph = buildGraph(nodes, edges);
		const pill = graph.pills.find((p) => p.box === "b" && p.kind === "import");
		const box = boxOf(graph, "b");
		expect(pill?.rect.x).toBeGreaterThanOrEqual(box.x + box.w);
	});

	it("spreads a box's pills over its height without overlapping them", () => {
		const graph = g();
		for (const id of ["atom", "user"]) {
			const rects = graph.pills.filter((p) => p.box === id).map((p) => p.rect);
			expect(rects.length).toBeLessThanOrEqual(6);
			for (let i = 0; i < rects.length - 1; i += 1) expect(rects[i].y + rects[i].h).toBeLessThanOrEqual(rects[i + 1].y + 0.001);
		}
		const box = boxOf(graph, "atom");
		const rects = graph.pills.filter((p) => p.box === "atom").map((p) => p.rect);
		const last = rects[rects.length - 1];
		expect((rects[0].y + last.y + last.h) / 2).toBeCloseTo(box.y + box.h / 2, 6);
	});

	it("names the boxes a pill reaches, heaviest first", () => {
		const pill = g().pills.find((p) => p.box === "atom" && p.kind === "typeImport");
		expect(textOfPill(pill!)).toBe("typeImport ×12");
		expect(targetsOf(seatsOfPill(pill!), (id: string) => id)).toEqual(["t0 ×4", "t1 ×4", "t2 ×4"]);
	});
});
