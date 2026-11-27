import { describe, expect, it } from "vitest";

import { passesFilters, scoreOf } from "@md-code/report-shared/findings-filter";
import type { FilterableFinding, FindingFilters } from "@md-code/report-shared/findings-filter";
import { SIGNALS } from "../../report/errorTypes/vocabulary/labels";

// Phase X3: the findings filter is ONE pure predicate. These tests pin the two
// facts the screen got wrong: `decision.signals` is an ARRAY of rows (a string
// index always read undefined → 0 → every slider floor rejected everything),
// and a cluster row has NO decision, so floors must not judge it.

const FIRST = SIGNALS[0].key;

const noFilters: FindingFilters = { kind: "all", query: "", floors: {} };

const withScore = (score: number): FilterableFinding => ({
	kind: "duplicate",
	message: "a duplicate of the canonical",
	left: { name: "formatDate", path: "src/utils/format.ts" },
	right: { name: "dateFormat", path: "packages/utils/format.ts" },
	decision: { signals: SIGNALS.map((s) => ({ key: s.key, score })) },
});

describe("scoreOf reads the signals ARRAY by row key", () => {
	it("finds the row with the requested key", () => {
		const finding = withScore(0.8);
		for (const signal of SIGNALS) expect(scoreOf(finding, signal.key)).toBe(0.8);
	});

	it("is 0 for a key no row carries", () => {
		expect(scoreOf(withScore(0.8), "no-such-group")).toBe(0);
	});

	it("is 0 when signals are empty or absent", () => {
		expect(scoreOf({ decision: { signals: [] } }, FIRST)).toBe(0);
		expect(scoreOf({ decision: {} }, FIRST)).toBe(0);
		expect(scoreOf({}, FIRST)).toBe(0);
	});
});

describe("passesFilters: signal floors", () => {
	it("floor 0.5 passes score 0.8", () => {
		expect(passesFilters(withScore(0.8), { ...noFilters, floors: { [FIRST]: 0.5 } })).toBe(true);
	});

	it("floor 0.5 rejects score 0.2", () => {
		expect(passesFilters(withScore(0.2), { ...noFilters, floors: { [FIRST]: 0.5 } })).toBe(false);
	});

	it("floor 0 never filters, even with empty or absent signals", () => {
		const floors = Object.fromEntries(SIGNALS.map((s) => [s.key, 0]));
		expect(passesFilters({ decision: { signals: [] } }, { ...noFilters, floors })).toBe(true);
		expect(passesFilters({ decision: {} }, { ...noFilters, floors })).toBe(true);
		expect(passesFilters({}, { ...noFilters, floors })).toBe(true);
	});

	it("a cluster row without a decision is EXEMPT from floors", () => {
		const cluster: FilterableFinding = { kind: "cluster", message: "3 copies across files" };
		const floors = Object.fromEntries(SIGNALS.map((s) => [s.key, 0.9]));
		expect(passesFilters(cluster, { ...noFilters, floors })).toBe(true);
	});

	it("every raised floor must be met, not just one", () => {
		const finding: FilterableFinding = {
			decision: {
				signals: [
					{ key: FIRST, score: 0.9 },
					{ key: SIGNALS[1].key, score: 0.1 },
				],
			},
		};
		expect(passesFilters(finding, { ...noFilters, floors: { [FIRST]: 0.5, [SIGNALS[1].key]: 0.5 } })).toBe(false);
	});
});

describe("passesFilters: kind chip", () => {
	it("keeps only the selected kind", () => {
		expect(passesFilters(withScore(0.8), { ...noFilters, kind: "duplicate" })).toBe(true);
		expect(passesFilters(withScore(0.8), { ...noFilters, kind: "similar" })).toBe(false);
	});

	it('"all" keeps every kind', () => {
		expect(passesFilters({ kind: "trash" }, noFilters)).toBe(true);
	});

	it("a cluster pair view is never a row", () => {
		expect(passesFilters({ clusterPair: true, kind: "duplicate" }, noFilters)).toBe(false);
	});
});

describe("passesFilters: text query", () => {
	it("matches names, paths and the message case-insensitively", () => {
		const finding = withScore(0.8);
		expect(passesFilters(finding, { ...noFilters, query: "FORMATDATE" })).toBe(true);
		expect(passesFilters(finding, { ...noFilters, query: "SRC/UTILS" })).toBe(true);
		expect(passesFilters(finding, { ...noFilters, query: "Canonical" })).toBe(true);
	});

	it("rejects a word nothing carries", () => {
		expect(passesFilters(withScore(0.8), { ...noFilters, query: "zebra" })).toBe(false);
	});

	it("an empty query never filters", () => {
		expect(passesFilters({}, { ...noFilters, query: "" })).toBe(true);
	});
});
