import { describe, expect, it } from "vitest";
import {
	buildGraph,
	visibleIds,
	loopKindsOf,
	edgeLines,
	pillSize,
	textFlow,
	computeDepths,
	COL,
} from "@md-code/sections/default/data-display/ConnectionsGraph/model/index.js";
import type { GraphNode, GraphEdge } from "@md-code/sections/default/data-display/ConnectionsGraph/model/index.js";

// The layout is GENERIC: these fixtures use a project-dependency graph — nodes
// `app`/`lib`/`utils`, edges of kind `imports`/`calls` — never FA vocabulary.

const node = (id: string, extra: Partial<GraphNode> = {}): GraphNode => ({ id, label: id.toUpperCase(), ...extra });
const edge = (from: string, to: string, kind = "imports", extra: Partial<GraphEdge> = {}): GraphEdge => ({ from, to, kind, ...extra });

describe("buildGraph — columns, positions, links", () => {
	it("places every node and routes every edge", () => {
		const nodes = [node("app"), node("lib"), node("utils")];
		const edges = [edge("app", "lib", "imports"), edge("lib", "utils", "calls")];
		const g = buildGraph(nodes, edges);
		expect(g.positions.size).toBe(3);
		expect(g.links.length).toBe(2);
		expect(g.width).toBeGreaterThan(COL.width);
		expect(g.height).toBeGreaterThan(0);
	});

	it("puts each node one column to the right of its predecessor", () => {
		const nodes = [node("app"), node("lib"), node("utils")];
		const edges = [edge("app", "lib"), edge("lib", "utils", "calls")];
		const g = buildGraph(nodes, edges);
		const x = (id: string): number => g.positions.get(id)?.x ?? -1;
		expect(x("app")).toBeLessThan(x("lib"));
		expect(x("lib")).toBeLessThan(x("utils"));
		expect(x("lib") - x("app")).toBeGreaterThanOrEqual(COL.width);
	});

	it("is deterministic for the same input", () => {
		const nodes = [node("a"), node("b")];
		const edges = [edge("a", "b")];
		const first = buildGraph(nodes, edges);
		const second = buildGraph(nodes, edges);
		expect([...first.positions.entries()]).toEqual([...second.positions.entries()]);
		expect(first.links.map((l) => l.path)).toEqual(second.links.map((l) => l.path));
	});

	it("does not shrink a box when the caller reports self-loops", () => {
		const nodes = [node("a"), node("b")];
		const edges = [edge("a", "b")];
		const plain = buildGraph(nodes, edges).positions.get("a")?.h ?? 0;
		const looped = buildGraph(nodes, edges, { loopsOf: (id) => (id === "a" ? 2 : 0) }).positions.get("a")?.h ?? 0;
		expect(looped).toBeGreaterThanOrEqual(plain);
	});

	it("sizes a box from its listed lines", () => {
		const edges = [edge("a", "b")];
		const withLines = buildGraph([node("a", { lines: ["one", "two", "three"] }), node("b")], edges).positions.get("a")?.h ?? 0;
		const plain = buildGraph([node("a"), node("b")], edges).positions.get("a")?.h ?? 0;
		expect(withLines).toBeGreaterThanOrEqual(plain);
	});

	it("drops a self-loop from the routed links (it is a badge, not an arrow)", () => {
		const nodes = [node("a"), node("b")];
		const g = buildGraph(nodes, [edge("a", "a", "imports"), edge("a", "b")]);
		expect(g.links.length).toBe(1);
	});
});

describe("visibleIds — focus, showAll, keep", () => {
	const nodes = [node("a"), node("b"), node("c"), node("lonely")];
	const edges = [edge("a", "b"), edge("b", "c")];

	it("keeps only edge-touched nodes by default", () => {
		const v = visibleIds({ nodes, edges, focus: null, showAll: false });
		expect([...v].sort()).toEqual(["a", "b", "c"]);
		expect(v.has("lonely")).toBe(false);
	});

	it("adds the focus and its neighbours", () => {
		const v = visibleIds({ nodes, edges, focus: "b", showAll: false });
		expect([...v].sort()).toEqual(["a", "b", "c"]);
	});

	it("shows every node when showAll", () => {
		const v = visibleIds({ nodes, edges, focus: null, showAll: true });
		expect(v.has("lonely")).toBe(true);
	});

	it("honours an explicit keep list", () => {
		const v = visibleIds({ nodes, edges, focus: null, showAll: false, keep: ["lonely"] });
		expect(v.has("lonely")).toBe(true);
	});
});

describe("computeDepths — tree parents for isolated nodes", () => {
	it("derives depth from parents", () => {
		const { depth } = computeDepths([node("a"), node("b", { parents: ["a"] })]);
		expect(depth.get("a")).toBe(0);
		expect(depth.get("b")).toBe(1);
	});
});

describe("edgeLines / pillSize — the arrow label", () => {
	it("lists kinds then chunked via mechanisms", () => {
		const e = edge("a", "b", "imports", { kinds: ["imports", "calls"], via: ["x", "y", "z", "w"] });
		const { kinds, via } = edgeLines(e);
		expect(kinds).toEqual(["imports", "calls"]);
		expect(via[0]).toBe("via x, y, z");
		expect(via[1]).toBe("w");
		const p = pillSize(e);
		// two kind lines + two chunked via lines
		expect(p.count).toBe(4);
		expect(p.w).toBeGreaterThan(0);
	});

	it("falls back to a single kind line", () => {
		const { kinds, via } = edgeLines(edge("a", "b", "calls"));
		expect(kinds).toEqual(["calls"]);
		expect(via).toEqual([]);
	});
});

describe("loopKindsOf — self-relation badges", () => {
	it("groups a self-loop's kinds and merges labels", () => {
		const loops = loopKindsOf([edge("a", "a", "imports", { label: "x" }), edge("a", "a", "imports")]);
		expect(loops.get("a")).toEqual([{ kind: "imports", who: ["x"] }]);
	});

	it("ignores cross-node edges", () => {
		const loops = loopKindsOf([edge("a", "b")]);
		expect(loops.size).toBe(0);
	});
});

describe("textFlow — the line rhythm", () => {
	it("grows with listed lines and badges", () => {
		const empty = textFlow(node("a"));
		const listed = textFlow(node("a", { lines: ["x", "y"] }));
		const badged = textFlow(node("a"), 2);
		expect(listed.height).toBeGreaterThan(empty.height);
		expect(badged.height).toBeGreaterThan(empty.height);
		expect(badged.badgeYs.length).toBe(2);
	});
});
