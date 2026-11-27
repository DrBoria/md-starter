import { describe, expect, it } from "vitest";

import { combine, effectiveMass, runDiscount, runPieces, weigh } from "../evidence/index.js";

/** The retention every test below states explicitly: each further item of a run halves. */
const HALF = 0.5;

describe("combine — independent pieces add up", () => {
	it("two 0.5 pieces combine to 0.75, not 1", () => {
		expect(combine([0.5, 0.5])).toBeCloseTo(0.75, 10);
	});

	it("no pieces is no evidence", () => {
		expect(combine([])).toBe(0);
	});

	it("is order independent and never exceeds 1", () => {
		expect(combine([0.2, 0.9, 0.4])).toBeCloseTo(combine([0.9, 0.4, 0.2]), 12);
		expect(combine([1, 1, 1])).toBe(1);
	});

	it("clamps a piece outside [0, 1]", () => {
		expect(combine([2])).toBe(1);
		expect(combine([-1])).toBe(0);
	});
});

describe("weigh — one group against the whole", () => {
	it("is the group's value saturating over its weight", () => {
		expect(weigh(1, 1, 1)).toBe(1);
		expect(weigh(0.5, 1, 1)).toBeCloseTo(0.5, 10);
	});

	it("is nothing for a group of no weight", () => {
		expect(weigh(1, 0, 5)).toBe(0);
	});

	it("grows with the weight it stands for", () => {
		expect(weigh(0.5, 2, 3)).toBeGreaterThan(weigh(0.5, 1, 3));
	});
});

describe("runDiscount — a same-form run loses weight per step", () => {
	it("follows the retention the caller states", () => {
		expect(runDiscount(0, HALF)).toBe(1);
		expect(runDiscount(1, HALF)).toBe(0.5);
		expect(runDiscount(2, HALF)).toBe(0.25);
		expect(runDiscount(3, HALF)).toBe(0.125);
	});

	it("honours another retention and floors a negative index at full weight", () => {
		expect(runDiscount(1, 0.8)).toBeCloseTo(0.8, 10);
		expect(runDiscount(-3, HALF)).toBe(1);
	});

	it("zero retention keeps only the first item of a run", () => {
		expect(runDiscount(0, 0)).toBe(1);
		expect(runDiscount(1, 0)).toBe(0);
	});
});

describe("runPieces — one discounted piece per observation", () => {
	it("discounts a contiguous run and keeps scattered items at full weight", () => {
		expect(runPieces([1, 2, 3, 4, 5], 1, HALF)).toEqual([1, 0.5, 0.25, 0.125, 0.0625]);
		expect(runPieces([1, 4, 7, 10, 13], 1, HALF)).toEqual([1, 1, 1, 1, 1]);
	});

	it("resets the run when the form changes", () => {
		expect(
			runPieces(
				[
					{ position: 1, form: "a" },
					{ position: 2, form: "b" },
					{ position: 3, form: "a" },
				],
				1,
				HALF,
			),
		).toEqual([1, 1, 1]);
	});

	it("starts every piece at the weight of one match", () => {
		expect(runPieces([1, 2], 0.5, HALF)).toEqual([0.5, 0.25]);
	});
});

describe("effectiveMass — how many independent pieces there are", () => {
	it("is zero for no observations", () => {
		expect(effectiveMass([], HALF)).toBe(0);
	});

	it("one observation is 1.0 before any discount", () => {
		expect(effectiveMass([{ position: 7, form: null }], HALF)).toBe(1);
		expect(effectiveMass([7], HALF)).toBe(1);
	});

	it("two adjacent same-form observations are 1.5", () => {
		expect(
			effectiveMass(
				[
					{ position: 1, form: "x" },
					{ position: 2, form: "x" },
				],
				HALF,
			),
		).toBeCloseTo(1.5, 10);
	});

	it("three adjacent same-form observations are 1.75, not 3", () => {
		const mass = effectiveMass(
			[
				{ position: 1, form: "x" },
				{ position: 2, form: "x" },
				{ position: 3, form: "x" },
			],
			HALF,
		);
		expect(mass).toBeCloseTo(1.75, 10);
		expect(mass).toBeLessThan(3);
	});

	it("observations of DIFFERENT forms keep full weight", () => {
		expect(
			effectiveMass(
				[
					{ position: 1, form: "x" },
					{ position: 2, form: "y" },
				],
				HALF,
			),
		).toBeCloseTo(2, 10);
		expect(
			effectiveMass(
				[
					{ position: 1, form: "x" },
					{ position: 2, form: "y" },
					{ position: 3, form: "z" },
				],
				HALF,
			),
		).toBeCloseTo(3, 10);
	});

	it("same-form observations scattered by a gap keep full weight", () => {
		expect(
			effectiveMass(
				[
					{ position: 1, form: "x" },
					{ position: 4, form: "x" },
					{ position: 7, form: "x" },
				],
				HALF,
			),
		).toBeCloseTo(3, 10);
	});

	it("a retention of 1 disables the discount", () => {
		expect(
			effectiveMass(
				[
					{ position: 1, form: "x" },
					{ position: 2, form: "x" },
					{ position: 3, form: "x" },
				],
				1,
			),
		).toBeCloseTo(3, 10);
	});

	it("a retention of 0 counts only the first item of each run", () => {
		expect(
			effectiveMass(
				[
					{ position: 1, form: "x" },
					{ position: 2, form: "x" },
					{ position: 3, form: "x" },
				],
				0,
			),
		).toBeCloseTo(1, 10);
	});
});
