import { describe, expect, it } from "vitest";
import { diffLines } from "@md-code/sections/default/data-display/CodeDiff/rows/diff.js";
import {
	resolveLanes,
	locate,
	rangeOf,
	pairTwins,
} from "@md-code/sections/default/data-display/CodeDiff/ribbon/model.js";
import { buildConnections } from "@md-code/sections/default/data-display/CodeDiff/ribbon/group.js";
import type { KeyedMark, MemberLink, MarkRow } from "@md-code/sections/default/data-display/CodeDiff/ribbon/model.js";

// The model says WHICH members correspond; the view finds WHERE and pairs the
// duplicate ranges. These lock the entities/utils-style behaviour.

const rowsOf = (a: string[], b: string[]): MarkRow[] =>
	diffLines({ startLine: 1, lines: a }, { startLine: 1, lines: b }).rows as MarkRow[];

const link = (name: string, extra: Partial<MemberLink> = {}): MemberLink => ({
	connectionId: `same:property:${name}`,
	leftColumn: "0",
	rightColumn: "1",
	left: { name },
	right: { name },
	...extra,
});

describe("rangeOf / locate", () => {
	it("finds a whole-word range", () => {
		expect(rangeOf("  id: string;", "id")).toEqual({ from: 2, to: 4 });
	});

	it("does not match a substring of a longer word", () => {
		expect(rangeOf("identifier: string;", "id")).toBeNull();
	});

	it("locates the row a name is declared on", () => {
		const rows = rowsOf(["interface A {", "  id: string;", "}"], ["interface B {", "  id: string;", "}"]);
		expect(locate({ rows, column: 0, name: "id" })?.line).toBe("2");
	});
});

describe("resolveLanes", () => {
	it("produces a ribbon with two ends and paired anchors", () => {
		const rows = rowsOf(["interface A {", "  id: string;", "}"], ["interface B {", "  id: string;", "}"]);
		const ribbons = resolveLanes(rows, ["0", "1"], [link("id")]);
		expect(ribbons.length).toBe(1);
		const r = ribbons[0];
		expect(r?.ends.length).toBe(2);
		expect(r?.ends[0]?.rows).toEqual(["2"]);
		expect(r?.anchors?.length).toBe(2);
		expect(r?.anchors?.[0]?.duplicate).toBeDefined();
	});

	it("keeps a one-sided link as a one-ended lane (added/removed member)", () => {
		const rows = rowsOf(["interface A {", "  id: string;", "}"], ["interface B {", "}"]);
		const lanes = resolveLanes(rows, ["0", "1"], [link("id")]);
		expect(lanes.length).toBe(1);
		expect(lanes[0]?.ends.length).toBe(1);
		expect(lanes[0]?.anchors?.length).toBe(1);
	});

	it("skips a link whose name is absent on BOTH sides", () => {
		const rows = rowsOf(["interface A {", "}"], ["interface B {", "}"]);
		expect(resolveLanes(rows, ["0", "1"], [link("id")]).length).toBe(0);
	});
});

// HONOR EXPLICIT ANCHOR SPANS: when a caller already resolved WHERE a value sits
// on a line (a value anchor after the key's colon), `locate` must use that span
// instead of re-searching the FIRST `\bname\b` occurrence — `"7": 7,` must paint
// the VALUE, not the key. Without a span the old search stays byte-identical.
const VALUE_LINE = '"7": 7,'; // index 1 = key "7", index 5 = value 7

describe("locate honors an explicit from/to span on the asked line", () => {
	it("returns the caller's value span instead of the first key occurrence", () => {
		const rows = rowsOf([VALUE_LINE], [VALUE_LINE]);
		expect(locate({ rows, column: 0, name: "7", line: 1, from: 5, to: 6 })).toEqual({ line: "1", from: 5, to: 6 });
	});

	it("without from/to the old first-occurrence search is unchanged", () => {
		const rows = rowsOf([VALUE_LINE], [VALUE_LINE]);
		expect(locate({ rows, column: 0, name: "7", line: 1 })).toEqual({ line: "1", from: 1, to: 2 });
	});

	it("an out-of-bounds span falls back to the name search", () => {
		const rows = rowsOf([VALUE_LINE], [VALUE_LINE]);
		expect(locate({ rows, column: 0, name: "7", line: 1, from: 5, to: 99 })).toEqual({ line: "1", from: 1, to: 2 });
		expect(locate({ rows, column: 0, name: "7", line: 1, from: 5, to: 5 })).toEqual({ line: "1", from: 1, to: 2 });
	});

	it("only the asked line may use the span", () => {
		const rows = rowsOf([VALUE_LINE, VALUE_LINE], [VALUE_LINE, VALUE_LINE]);
		expect(locate({ rows, column: 0, name: "7", line: 2, from: 5, to: 6 })).toEqual({ line: "2", from: 5, to: 6 });
	});
});

describe("resolveLanes carries a link end's from/to into the ribbon anchors", () => {
	const spanned = (line: number): MemberLink => ({
		connectionId: "same:value:7",
		leftColumn: "0",
		rightColumn: "1",
		left: { name: "7", line, from: 5, to: 6 },
		right: { name: "7", line, from: 5, to: 6 },
	});

	it("paints the value span on both sides, not the key", () => {
		const rows = rowsOf([VALUE_LINE], [VALUE_LINE]);
		const ribbons = resolveLanes(rows, ["0", "1"], [spanned(1)]);
		expect(ribbons.length).toBe(1);
		expect((ribbons[0]?.anchors ?? []).map((a) => [a.line, a.from, a.to])).toEqual([
			["1", 5, 6],
			["1", 5, 6],
		]);
	});

	it("a link end without a span keeps the old name search", () => {
		const rows = rowsOf([VALUE_LINE], [VALUE_LINE]);
		const noSpan: MemberLink = {
			connectionId: "same:value:7",
			leftColumn: "0",
			rightColumn: "1",
			left: { name: "7", line: 1 },
			right: { name: "7", line: 1 },
		};
		const ribbons = resolveLanes(rows, ["0", "1"], [noSpan]);
		expect((ribbons[0]?.anchors ?? []).map((a) => [a.from, a.to])).toEqual([
			[1, 2],
			[1, 2],
		]);
	});
});

describe("pairTwins", () => {
	it("pairs the k-th occurrence on each side by key", () => {
		const marks: KeyedMark[] = [
			{ column: "0", line: "1", from: 0, to: 2, name: "id", key: "id" },
			{ column: "1", line: "1", from: 0, to: 2, name: "id", key: "id" },
		];
		const out = pairTwins(marks);
		expect(out[0]?.duplicate?.column).toBe("1");
		expect(out[1]?.duplicate?.column).toBe("0");
	});
});

describe("buildConnections", () => {
	it("groups consecutive rows with the same key into one ribbon", () => {
		const ribbons = buildConnections([
			{ group: "g", cells: { "0": "1", "1": "1" } },
			{ group: "g", cells: { "0": "2", "1": "2" } },
			{ group: null, cells: {} },
		]);
		expect(ribbons.length).toBe(1);
		expect(ribbons[0]?.ends.find((e) => e.column === "0")?.rows).toEqual(["1", "2"]);
	});
});
