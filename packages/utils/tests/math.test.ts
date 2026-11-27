import { describe, expect, it } from "vitest";

import { atLeast, clamp01, ratio, saturate } from "../math/index.js";

describe("clamp01 — one number inside [0, 1]", () => {
	it("keeps what is already inside", () => {
		expect(clamp01(0)).toBe(0);
		expect(clamp01(0.4)).toBe(0.4);
		expect(clamp01(1)).toBe(1);
	});

	it("pulls what is outside to the nearest edge", () => {
		expect(clamp01(-2)).toBe(0);
		expect(clamp01(2)).toBe(1);
	});
});

describe("saturate — accumulation that never reaches certainty", () => {
	it("one match is worth its weight, many approach 1 without reaching it", () => {
		expect(saturate(1, 0.2)).toBeCloseTo(0.2, 10);
		expect(saturate(10, 0.2)).toBeLessThan(1);
		expect(saturate(1000, 0.2)).toBeCloseTo(1, 10);
	});

	it("is strictly monotone in the count", () => {
		const ladder = [0, 1, 2, 5, 20].map((count) => saturate(count, 0.2));
		for (let index = 1; index < ladder.length; index += 1) expect(ladder[index]).toBeGreaterThan(ladder[index - 1]);
	});

	it("clamps a weight outside [0, 1] and a negative count", () => {
		expect(saturate(3, 2)).toBe(1);
		expect(saturate(-5, 0.2)).toBe(0);
	});
});

describe("ratio — a matched part over its total", () => {
	it("is the raw share", () => {
		expect(ratio(4, 4)).toBe(1);
		expect(ratio(4, 10)).toBeCloseTo(0.4, 10);
	});

	it("answers 0 when there is nothing to compare", () => {
		expect(ratio(0, 0)).toBe(0);
		expect(ratio(3, 0)).toBe(0);
		expect(ratio(1, -2)).toBe(0);
	});

	it("stays inside [0, 1] for an over-counted part", () => {
		expect(ratio(7, 5)).toBe(1);
	});
});

describe("atLeast — an inclusive floor", () => {
	it("includes the floor itself", () => {
		expect(atLeast(2, 3)).toBe(false);
		expect(atLeast(3, 3)).toBe(true);
		expect(atLeast(3.0001, 3)).toBe(true);
	});
});
