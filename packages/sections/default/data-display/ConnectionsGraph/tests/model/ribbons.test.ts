import { describe, it, expect } from "vitest";
import { buildGraph } from "@md-code/sections/default/data-display/ConnectionsGraph/model/index";
import { STEP, GAP } from "@md-code/sections/default/data-display/ConnectionsGraph/model/layout/ribbons";
import type { GraphEdge, GraphNode } from "@md-code/sections/default/data-display/ConnectionsGraph/model/index";

// THE RIBBONS. One kind, one box side, ONE wire: its arrows share one port and one
// lane, so `typeImport` reaches its five boxes through ONE pill. These tests pin the
// split, the order (the filter's vocabulary), the step and the gap, the one pill per
// (box, kind): `import ×117` covers both directions and both sides of that kind.

const node = (id: string, column?: number): GraphNode => ({
	id,
	label: id,
	...(column == null ? {} : { column }),
});

const edge = (from: string, to: string, kind: string, over: Partial<GraphEdge> = {}): GraphEdge => ({
	from,
	to,
	kind,
	kinds: [kind],
	...over,
});

const targets = (n: number): string[] => Array.from({ length: n }, (_, i) => `t${i}`);

describe("ribbons: the split", () => {
	it("folds every arrow of one kind on one box side into ONE ribbon and ONE pill", () => {
		// `atom` may `typeImport` five boxes: that is ONE wire, not five.
		const nodes = [node("atom", 1), ...targets(5).map((id) => node(id, 2))];
		const edges = targets(5).map((id) => edge("atom", id, "typeImport", { count: 4 }));
		const g = buildGraph(nodes, edges);

		const out = g.ribbons.filter((r) => r.box === "atom" && r.dir === "out");
		expect(out).toHaveLength(1);
		expect(out[0].kind).toBe("typeImport");
		expect(out[0].side).toBe("right");
		expect(out[0].seats).toHaveLength(5);
		// Nineteen places over five boxes, and the pill says exactly that.
		expect(out[0].count).toBe(20);
		expect(out[0].others).toBe(5);
		expect(out[0].text).toBe("typeImport ×20");
		expect(g.links).toHaveLength(5);
	});

	it("keeps the two directions of one kind apart", () => {
		// `import` leaves the box AND comes back into it: two ribbons, two pills.
		const nodes = [node("a", 0), node("b", 1), node("c", 1)];
		const edges = [edge("b", "a", "import"), edge("b", "c", "import"), edge("a", "b", "import")];
		const g = buildGraph(nodes, edges);
		const ofB = g.ribbons.filter((r) => r.box === "b" && r.kind === "import");
		expect(ofB.map((r) => r.dir).sort()).toEqual(["in", "out"]);
		expect(ofB.every((r) => r.side === "left")).toBe(true);
	});

	it("sums the instances and the refusals of its members", () => {
		const nodes = [node("a", 0), node("b", 1), node("c", 1)];
		const edges = [
			edge("a", "b", "import", { count: 4 }),
			edge("a", "c", "import", { count: 2, broken: true }),
			edge("a", "c", "import", { count: 1 }),
		];
		const g = buildGraph(nodes, edges);
		// The two arrows to `c` of the same kind are ONE wire: an observed instance
		// and a refused one never draw side by side — the refusal is on the pill.
		const out = g.ribbons.find((r) => r.box === "a" && r.dir === "out" && r.kind === "import");
		expect(out?.seats).toHaveLength(2);
		expect(out?.count).toBe(7);
		expect(out?.broken).toBe(2);
		expect(out?.text).toBe("import ×7 · ✕2");
	});

	it("crosses a kind out when every one of its places is refused", () => {
		const g = buildGraph([node("a", 0), node("b", 1)], [edge("a", "b", "import", { count: 2, broken: true })]);
		expect(g.ribbons[0].text).toBe("✕ import ×2");
	});
});

describe("ribbons: the order on a box side", () => {
	// The caller's kind vocabulary — what the filter chips read, so a ribbon stands
	// where its chip stands.
	const vocabulary = ["declare", "export", "import", "call", "read", "typeImport"];

	it("stacks the kinds of one side in the vocabulary's order, whatever the input order", () => {
		const nodes = [node("box", 1), ...targets(6).map((id) => node(id, 2))];
		const shuffled = ["read", "typeImport", "declare", "import", "call", "export"];
		const edges = shuffled.map((kind, i) => edge("box", `t${i}`, kind));
		const g = buildGraph(nodes, edges, { kindOrder: vocabulary });
		const out = g.ribbons.filter((r) => r.box === "box" && r.dir === "out");
		expect(out.map((r) => r.kind)).toEqual(vocabulary);
		// And they are laid out in that order: top to bottom.
		const ys = out.map((r) => r.y);
		expect([...ys].sort((a, b) => a - b)).toEqual(ys);
	});

	it("puts an unknown kind last, so a consumer without a vocabulary still gets a stable stack", () => {
		const nodes = [node("box", 1), node("x", 2), node("y", 2)];
		const edges = [edge("box", "x", "zzz"), edge("box", "y", "assign")];
		const g = buildGraph(nodes, edges, { kindOrder: ["assign"] });
		expect(g.ribbons.filter((r) => r.box === "box").map((r) => r.kind)).toEqual(["assign", "zzz"]);
	});
});

describe("ribbons: the step and the gap", () => {
	// A roomy box keeps the exact steps: 2.5 px between the members of one kind,
	// 12 px between two kinds. Only a box too short for that compresses them.
	const roomy = (): ReturnType<typeof buildGraph> => {
		const nodes = [node("box", 1), ...targets(3).map((id) => node(id, 2))];
		const edges = ["a", "b", "c"].flatMap((kind) => targets(3).map((id) => edge("box", id, kind)));
		return buildGraph(nodes, edges, { kindOrder: ["a", "b", "c"] });
	};

	it("steps the members 2.5 px apart and leaves 12 px between two ribbons", () => {
		const out = roomy().ribbons.filter((r) => r.box === "box" && r.dir === "out");
		for (const r of out) {
			const gaps = r.seats.slice(1).map((s, i) => s.y - r.seats[i].y);
			for (const d of gaps) expect(d).toBeCloseTo(STEP, 6);
		}
		for (let i = 0; i < out.length - 1; i += 1) {
			const last = out[i].seats[out[i].seats.length - 1].y;
			const first = out[i + 1].seats[0].y;
			expect(first - last).toBeCloseTo(GAP, 6);
		}
	});

	it("centres the stack on the box", () => {
		const g = roomy();
		const box = g.positions.get("box");
		const out = g.ribbons.filter((r) => r.box === "box" && r.dir === "out");
		const top = out[0].seats[0].y;
		const bottom = out[out.length - 1].seats[out[out.length - 1].seats.length - 1].y;
		expect((top + bottom) / 2).toBeCloseTo((box?.y ?? 0) + (box?.h ?? 0) / 2, 6);
	});

	it("compresses inside a short box instead of growing it", () => {
		// Sixty arrows of one kind out of a box that cannot hold sixty ports: the
		// step shrinks — the ribbon stays one wire — and the box keeps its height.
		const nodes = [node("box", 1), ...targets(60).map((id) => node(id, 2))];
		const edges = targets(60).map((id) => edge("box", id, "import"));
		const g = buildGraph(nodes, edges);
		const box = g.positions.get("box") as { y: number; h: number };
		const out = g.ribbons.filter((r) => r.box === "box" && r.dir === "out");
		expect(out).toHaveLength(1);
		const step = out[0].seats[1].y - out[0].seats[0].y;
		expect(step).toBeLessThan(STEP);
		// Every port stays inside the box: nothing is pushed past its edges.
		for (const s of out[0].seats) {
			expect(s.y).toBeGreaterThanOrEqual(box.y - 1);
			expect(s.y).toBeLessThanOrEqual(box.y + box.h + 1);
		}
		expect(box.h).toBeLessThanOrEqual(120);
	});
});
