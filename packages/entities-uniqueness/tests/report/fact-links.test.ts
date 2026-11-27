import { describe, expect, it } from "vitest";
import { offsetAfterKey } from "@md-code/utils/text";
import {
	factLinks,
	findKeyColon,
} from "@md-code/entities-uniqueness/report/user-report/data/fact-links.js";
import type {
	FactRow,
	FactSpec,
	SourceSpan,
} from "@md-code/entities-uniqueness/report/user-report/data/fact-links.js";

// A scored fact becomes a link anchored on the exact range it was scored on:
// the NAME inside its quotes, or the TYPE after the name's colon. These lock
// the placement rules the report depends on.

const spans = (): { left: SourceSpan; right: SourceSpan } => ({
	left: { startLine: 10, lines: ["const props = {", '  name: "NodeBox",', '  kind: "board",', "};"] },
	right: { startLine: 10, lines: ["const props = {", "  name: 'NodeBox',", '  kind: "board",', "};"] },
});

const nameFact: FactSpec = { fact: "name", anchor: "name", label: "name", degree: 1, shared: true };
const typeFact: FactSpec = { fact: "type", anchor: "type", label: "name type", degree: 0.62, shared: true };
const kindFact: FactSpec = { fact: "kind", anchor: "type", label: "kind", degree: 1, shared: false };

const row = (): FactRow => ({
	name: "NodeBox",
	left: { name: "NodeBox", type: "FC<Props>", line: 11 },
	right: { name: "NodeBox", type: "FC<Props>", line: 11 },
});

describe("factLinks", () => {
	it("emits one link per fact, in the order the facts were scored", () => {
		const links = factLinks(row(), [nameFact, typeFact, kindFact], spans());

		expect(links.map((link) => link.connectionId)).toEqual([
			"same:name:NodeBox",
			"same:type:NodeBox",
			"same:kind:NodeBox",
		]);
	});

	it("anchors the name inside its quotes on both sides", () => {
		const [name] = factLinks(row(), [nameFact], spans());

		expect(name?.left).toEqual({ name: "NodeBox", key: "name:NodeBox", line: 11, from: 9, to: 16 });
		expect(name?.right).toEqual({ name: "NodeBox", key: "name:NodeBox", line: 11, from: 9, to: 16 });
	});

	it("prints the percentage only for a partial agreement", () => {
		const links = factLinks(row(), [nameFact, typeFact], spans());

		expect(links.map((link) => link.label)).toEqual(["name", "name type · 62%"]);
	});

	it("marks a one-sided fact as differs without borrowing the other end", () => {
		const [kind] = factLinks({ name: "Ghost", left: { name: "Ghost" }, right: null }, [kindFact]);

		expect(kind?.tone).toBe("differs");
		expect(kind?.right).toBeNull();
		expect(kind?.left).toEqual({ name: "Ghost", key: "kind:Ghost" });
	});

	it("keeps the reported line when there is no span to place the fact in", () => {
		const [name] = factLinks({ name: "Ghost", left: { name: "Ghost", line: 3 }, right: null }, [nameFact]);

		expect(name?.left).toEqual({ name: "Ghost", key: "name:Ghost", line: 3 });
	});

	it("honours the caller's column ids", () => {
		const [name] = factLinks(row(), [nameFact], {}, { left: "L", right: "R" });

		expect([name?.leftColumn, name?.rightColumn]).toEqual(["L", "R"]);
	});

	it("emits nothing when neither side declares the fact's member", () => {
		expect(factLinks({ name: "Ghost", left: null, right: null }, [nameFact])).toEqual([]);
	});
});

describe("offsetAfterKey", () => {
	it("finds the colon after a quoted or bare key", () => {
		expect(offsetAfterKey("name", '  name: "x",')).toBe(7);
		expect(offsetAfterKey("a.b", "  'a.b': 1,")).toBe(8);
	});

	it("accepts an optional marker before the colon", () => {
		expect(offsetAfterKey("name", "  name? : 1")).toBe(9);
	});

	it("returns null when the line has no such key", () => {
		expect(offsetAfterKey("x", "nothing here")).toBeNull();
	});
});

describe("findKeyColon", () => {
	const lines = ["a {", "  name: 1,", "  kind: 2", "}"];

	it("scans forward from the cursor to the key", () => {
		expect(findKeyColon("kind", lines, { line: 0, col: 0 })).toEqual({ line: 2, col: 7 });
	});

	it("starts at the cursor column on the cursor line", () => {
		expect(findKeyColon("name", ["  name: 1,", "  name: 2"], { line: 1, col: 0 })).toEqual({ line: 1, col: 7 });
	});

	it("returns null when the key never appears", () => {
		expect(findKeyColon("nope", lines, { line: 0, col: 0 })).toBeNull();
	});
});
