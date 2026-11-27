import { describe, expect, it } from "vitest";

import { countBy, page, uniqueSorted, withPagination } from "../collection/index.js";

describe("countBy", () => {
	it("counts items per key value, in first-seen order", () => {
		const items = [
			{ kind: "b", id: 1 },
			{ kind: "a", id: 2 },
			{ kind: "b", id: 3 },
		];
		expect(countBy(items, "kind")).toEqual([
			{ value: "b", count: 2 },
			{ value: "a", count: 1 },
		]);
	});

	it("has no buckets for no items", () => {
		expect(countBy([], "kind")).toEqual([]);
	});
});

describe("uniqueSorted", () => {
	it("removes repeats and sorts with the given comparison", () => {
		expect(uniqueSorted([10, 2, 10, 1], (left, right) => left - right)).toEqual([1, 2, 10]);
	});

	it("sorts strings with their own comparison", () => {
		expect(uniqueSorted(["b", "a", "b"], (left, right) => left.localeCompare(right))).toEqual(["a", "b"]);
	});

	it("has nothing to sort in an empty list", () => {
		expect(uniqueSorted([], (left: number, right: number) => left - right)).toEqual([]);
	});
});

describe("page", () => {
	const items = [1, 2, 3, 4, 5, 6, 7];

	it("takes the items between two page boundaries", () => {
		expect(page(items, 3, 0)).toEqual([1, 2, 3]);
		expect(page(items, 3, 1)).toEqual([4, 5, 6]);
		expect(page(items, 3, 2)).toEqual([7]);
	});

	it("is empty past the end", () => {
		expect(page(items, 3, 9)).toEqual([]);
	});

	it("keeps the former name working", () => {
		expect(withPagination(items, 3, 1)).toEqual([4, 5, 6]);
	});
});
