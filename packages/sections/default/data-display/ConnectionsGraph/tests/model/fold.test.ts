import { describe, expect, it } from "vitest";
import { foldEdges } from "@md-code/sections/default/data-display/ConnectionsGraph/model/index";
import type { GraphEdge } from "@md-code/sections/default/data-display/ConnectionsGraph/model/index";

// ONE WIRE PER (source, target, kind): the report sends an observed relation and
// a declared-only hint about the same pair as two edges, and two parallel wires
// in one lane is exactly the wall the owner refuses to read.
const edge = (over: Partial<GraphEdge> = {}): GraphEdge => ({
	from: "atom",
	to: "state",
	kind: "typeImport",
	kinds: ["typeImport"],
	...over,
});

describe("foldEdges: one wire per pair", () => {
	it("folds the declared hint into the observed wire and keeps it solid", () => {
		const folded = foldEdges([edge({ count: 19 }), edge({ count: 1, muted: true })]);
		expect(folded).toHaveLength(1);
		expect(folded[0].muted).toBe(false);
		expect(folded[0].count).toBe(19);
	});

	it("stays dashed when the pair is declared and never observed", () => {
		const folded = foldEdges([edge({ muted: true }), edge({ muted: true, count: 2 })]);
		expect(folded).toHaveLength(1);
		expect(folded[0].muted).toBe(true);
		expect(folded[0].count).toBe(3);
	});

	it("keeps ONE wire when a pair is both observed and refused — the refusal rides on the pill", () => {
		// Two parallel pink `typeImport` lines (solid + dashed) are what the owner
		// called a wall: the refusal is a fact about the pair, not a second pair.
		const folded = foldEdges([edge({ count: 109 }), edge({ count: 2, broken: true })]);
		expect(folded).toHaveLength(1);
		expect(folded[0].broken).toBeUndefined();
		expect(folded[0].count).toBe(111);
		expect(folded[0].refused).toBe(2);
	});

	it("keeps the dash when every instance of the pair is refused", () => {
		const folded = foldEdges([edge({ count: 1, broken: true }), edge({ count: 2, broken: true })]);
		expect(folded).toHaveLength(1);
		expect(folded[0].broken).toBe(true);
		expect(folded[0].count).toBe(3);
	});

	it("never folds two different kinds or two different targets", () => {
		const folded = foldEdges([edge(), edge({ kind: "import", kinds: ["import"] }), edge({ to: "class" })]);
		expect(folded).toHaveLength(3);
	});
});
