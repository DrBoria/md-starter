import { describe, expect, it } from "vitest";
import {
	mergeRows,
	mergeColumns,
	rowAliases,
	mergeBoard,
} from "@md-code/sections/default/data-display/CodeDiff/columns/merge.js";
import type { MergedRow } from "@md-code/sections/default/data-display/CodeDiff/columns/merge.js";
import type { Column } from "@md-code/sections/default/data-display/CodeDiff/columns/types.js";
import type { Row } from "@md-code/sections/default/data-display/CodeDiff/rows/types.js";
import type { Ribbon } from "@md-code/sections/default/data-display/CodeDiff/ribbon/types.js";

// THE MERGE LAW (column/row display), tab-agnostic: adjacent rows whose
// NORMALIZED TEXT is 100% identical collapse into ONE displayed row; 99% similar
// stays two; ribbon ends written against any member map onto the merged row.

const row = (id: string, text: string, extra: Partial<Row> = {}): Row => ({ id, text, ...extra });

describe("(a) adjacent identical-text rows merge into ONE displayed row", () => {
	it("merges two adjacent rows whose text is identical after whitespace normalization", () => {
		const merged = mergeRows([row("1", "  return value;  "), row("2", "return value;")]);
		expect(merged.length).toBe(1);
		expect(merged[0]?.id).toBe("1");
		expect(merged[0]?.memberIds).toEqual(["1", "2"]);
	});

	it("merges in ANY column — the law lives on the column, not a specific tab", () => {
		const columns: Column[] = [
			{ id: "code", rows: [row("1", "x"), row("2", "x")] },
			{ id: "ast", rows: [row("1", "x"), row("2", "x"), row("3", "y")] },
		];
		const merged = mergeColumns(columns);
		expect(merged[0]?.rows?.length).toBe(1);
		expect(merged[1]?.rows?.length).toBe(2);
		expect((merged[1]?.rows?.[0] as MergedRow | undefined)?.memberIds).toEqual(["1", "2"]);
	});

	it("keeps a truthful gutter range for the merged block", () => {
		const merged = mergeRows([
			row("1", "}", { plate: "10" }),
			row("2", "}", { plate: "11" }),
			row("3", "}", { plate: "12" }),
		]);
		expect(merged.length).toBe(1);
		expect(merged[0]?.plate).toBe("10–12");
	});
});

describe("(b) 99%-similar rows stay two — never merge", () => {
	it("a one-character difference is different text", () => {
		const merged = mergeRows([row("1", "return value;"), row("2", "return values;")]);
		expect(merged.length).toBe(2);
	});

	it("a text change always starts a new display row even between identical runs", () => {
		const merged = mergeRows([row("1", "a"), row("2", "a"), row("3", "b"), row("4", "a")]);
		expect(merged.map((m) => m.memberIds)).toEqual([["1", "2"], ["3"], ["4"]]);
	});

	it("rows with no text are not merged (nothing to deduplicate)", () => {
		expect(mergeRows([row("1", ""), row("2", "")]).length).toBe(2);
	});

	it("keys ONLY on text identity — a shared group/tone never merges different text", () => {
		const merged = mergeRows([
			row("1", "a", { group: "g", tone: "same" }),
			row("2", "b", { group: "g", tone: "same" }),
		]);
		expect(merged.length).toBe(2);
	});

	it("keys ONLY on text identity — different groups/tone still merge identical text", () => {
		const merged = mergeRows([
			row("1", "a", { group: "g1", tone: "same" }),
			row("2", "a", { group: "g2", tone: "differs" }),
		]);
		expect(merged.length).toBe(1);
		expect(merged[0]?.memberIds).toEqual(["1", "2"]);
	});

	it("compares the FULL rendered text of explicit-span rows", () => {
		const spans = (text: string) => [{ text }];
		const merged = mergeRows([
			{ id: "1", spans: spans("same") },
			{ id: "2", spans: spans("same") },
			{ id: "3", spans: spans("other") },
		]);
		expect(merged.map((m) => m.memberIds)).toEqual([["1", "2"], ["3"]]);
	});
});

describe("ribbon ends/anchors map any member onto the merged row", () => {
	const columns: Column[] = [{ id: "0", rows: [row("1", "same"), row("2", "same"), row("3", "other")] }];
	const ribbons: Ribbon[] = [
		{
			id: "r",
			tone: "duplicate",
			ends: [{ column: "0", rows: ["1", "2"] }],
			anchors: [
				{ column: "0", line: "2", from: 0, to: 4 },
				{ column: "0", line: "3", from: 0, to: 5, duplicate: { column: "0", line: "2", from: 0, to: 4 } },
			],
		},
	];

	it("aliases each member id to the merged row id", () => {
		const merged = mergeColumns(columns);
		const aliases = rowAliases(merged);
		expect(aliases.get("0::1")).toBe("1");
		expect(aliases.get("0::2")).toBe("1");
		// An unmerged row is its own target (the identity mapping).
		expect(aliases.get("0::3")).toBe("3");
	});

	it("dedupes the end rows and remaps anchor lines onto the merged row", () => {
		const display = mergeBoard(columns, ribbons);
		const end = display.ribbons[0]?.ends[0];
		expect(end?.rows).toEqual(["1"]);
		expect(display.ribbons[0]?.anchors?.[0]?.line).toBe("1");
		expect(display.ribbons[0]?.anchors?.[1]?.line).toBe("3");
		expect(display.ribbons[0]?.anchors?.[1]?.duplicate?.line).toBe("1");
	});

	it("keeps every chain's own id (the pairing law is untouched)", () => {
		const display = mergeBoard(columns, ribbons);
		expect(display.ribbons.map((ribbon) => ribbon.id)).toEqual(["r"]);
	});
});
