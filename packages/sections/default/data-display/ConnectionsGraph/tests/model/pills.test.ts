import { describe, it, expect } from "vitest";
import {
	buildGraph,
	seatsOfPill,
	targetsOf,
	textOfPill,
} from "@md-code/sections/default/data-display/ConnectionsGraph/model/index";
import type { Box, GraphEdge, GraphNode } from "@md-code/sections/default/data-display/ConnectionsGraph/model/index";

// THE PILLS. The selected entity's box is the ONE box that wears the counts:
// one kind there is ONE label — `import ×117` — however many arrows, directions,
// sides and targets it has, and the boxes it reaches stay bare. These tests pin
// that: one pill per kind on the centre, the directions summed, no arrow in the
// text, the refused part only when something is refused.

const node = (id: string, column?: number): GraphNode => ({ id, label: id, ...(column == null ? {} : { column }) });

const edge = (from: string, to: string, kind: string, over: Partial<GraphEdge> = {}): GraphEdge => ({
	from,
	to,
	kind,
	kinds: [kind],
	...over,
});

const targets = (n: number): string[] => Array.from({ length: n }, (_, i) => `t${i}`);

const g = (centre: string | null = null): ReturnType<typeof buildGraph> => {
	const nodes = [node("atom", 1), ...targets(3).map((id) => node(id, 2)), node("user", 0)];
	const edges = [
		...targets(3).map((id) => edge("atom", id, "typeImport", { count: 4 })),
		edge("atom", "user", "import"),
		edge("user", "atom", "read"),
	];
	return buildGraph(nodes, edges, { kindOrder: ["import", "read", "typeImport"], centre });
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

	it("keeps the counts on the selected entity's box and nowhere else", () => {
		const graph = g("atom");
		expect(graph.pills.length).toBeGreaterThan(0);
		expect(new Set(graph.pills.map((p) => p.box))).toEqual(new Set(["atom"]));
		// One pill per kind, never two for one kind, and no arrow anywhere in the text.
		const keys = graph.pills.map((p) => `${p.box}|${p.kind}`);
		expect(new Set(keys).size).toBe(keys.length);
		expect(graph.pills.map((p) => textOfPill(p))).toEqual(["import ×1", "read ×1", "typeImport ×12"]);
		for (const p of graph.pills) expect(textOfPill(p)).not.toMatch(/→/);
		// The boxes it reaches carry no counts of their own.
		expect(graph.pills.some((p) => p.box === "user" || p.box === "t0")).toBe(false);
	});

	it("prints the refused part only when the architecture refuses something", () => {
		const nodes = [node("atom", 1), node("ok", 2), node("bad", 2), node("nope", 2)];
		const edges = [
			edge("atom", "ok", "typeImport", { count: 3 }),
			edge("atom", "bad", "typeImport", { count: 4, broken: true }),
			edge("atom", "nope", "import", { broken: true }),
		];
		const graph = buildGraph(nodes, edges, { centre: "atom" });
		const mixed = graph.pills.find((p) => p.kind === "typeImport");
		expect(textOfPill(mixed!)).toBe("typeImport ×7 · ✕4");
		const refused = graph.pills.find((p) => p.kind === "import");
		expect(textOfPill(refused!)).toBe("✕ import ×1");
	});

	it("names the boxes a pill reaches, heaviest first", () => {
		const pill = g().pills.find((p) => p.box === "atom" && p.kind === "typeImport");
		expect(textOfPill(pill!)).toBe("typeImport ×12");
		expect(targetsOf(seatsOfPill(pill!), (id: string) => id)).toEqual(["t0 ×4", "t1 ×4", "t2 ×4"]);
	});
});
