import { describe, expect, it } from "vitest";
import {
	segmentsToEnds,
	stubConnection,
} from "@md-code/utils-uniqueness/report/user-report/data/lanes/lane-data.js";

// A lane's flat `{ column, items }` ends are DERIVED from its segments, so a
// reader can never disagree with the picture about which rows a lane covers.

describe("segmentsToEnds", () => {
	it("unions each column, deduplicated and numerically sorted", () => {
		expect(
			segmentsToEnds([
				{ left: [10, 2], right: [] },
				{ left: [2, 1], right: [3] },
			]),
		).toEqual([
			{ column: "0", items: ["1", "2", "10"] },
			{ column: "1", items: ["3"] },
		]);
	});

	it("returns both columns empty for an empty lane", () => {
		expect(segmentsToEnds([])).toEqual([
			{ column: "0", items: [] },
			{ column: "1", items: [] },
		]);
	});
});

describe("stubConnection", () => {
	it("draws the left end only for a stub on column 0", () => {
		const stub = stubConnection("same:name:NodeBox", "name", "0", 7);

		expect(stub).toEqual({
			connectionId: "same:name:NodeBox",
			label: "name",
			tone: "diff",
			segments: [{ left: ["7"], right: [] }],
			ends: [
				{ column: "0", items: ["7"] },
				{ column: "1", items: [] },
			],
		});
	});

	it("draws the right end only for a stub on column 1", () => {
		const stub = stubConnection("same:name:NodeBox", "name", "1", "12");

		expect(stub.segments).toEqual([{ left: [], right: ["12"] }]);
		expect(stub.ends).toEqual([
			{ column: "0", items: [] },
			{ column: "1", items: ["12"] },
		]);
	});

	it("orders line numbers numerically, not as text", () => {
		const stub = stubConnection("same:name:NodeBox", "name", "0", 10);

		expect(stub.ends[0].items).toEqual(["10"]);
		expect(segmentsToEnds([{ left: [9, 10], right: [] }, { left: [100], right: [] }])[0].items).toEqual([
			"9",
			"10",
			"100",
		]);
	});
});
