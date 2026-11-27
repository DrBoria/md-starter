import { describe, expect, it } from "vitest";

import { normalizeTypeString, stringSimilarity, tokenDice, typeSimilarity } from "../similarity/index";

describe("normalizeTypeString — the Z1 comparison spelling", () => {
	it("collapses spacing around type punctuation and drops optionality", () => {
		expect(normalizeTypeString("Map<number, Range[]>")).toBe("Map<number,Range[]>");
		expect(normalizeTypeString("  { a : T ; b : U }  ")).toBe("{a:T;b:U}");
		expect(normalizeTypeString("string ?")).toBe("string");
	});

	it("keeps genuinely different types different", () => {
		expect(normalizeTypeString("string")).not.toBe(normalizeTypeString("number"));
	});
});

describe("typeSimilarity — graduated, symmetric, pure", () => {
	it("same type written with different spacing is 1", () => {
		expect(typeSimilarity("Map<number,Range[]>", "Map<number, Range[]>")).toBe(1);
	});

	it("unrelated identifier types are not similar", () => {
		expect(typeSimilarity("HideTextMethod", "UglyRevelation")).toBe(0);
	});

	it("a shared generic with a differing argument lands in the middle", () => {
		const share = typeSimilarity("Map<number,Range[]>", "Map<string,Range[]>");
		expect(share).toBeGreaterThan(0);
		expect(share).toBeLessThan(1);
	});

	it("is symmetric", () => {
		expect(typeSimilarity("Promise<string[]>", "Promise<string>")).toBeCloseTo(
			typeSimilarity("Promise<string>", "Promise<string[]>"),
			12,
		);
	});

	it("an empty side is no overlap", () => {
		expect(typeSimilarity("string", "")).toBe(0);
		expect(typeSimilarity("", "")).toBe(1);
	});
});

describe("tokenDice — multiset overlap", () => {
	it("counts repeated tokens per occurrence", () => {
		expect(tokenDice(["a", "a", "b"], ["a", "b", "b"])).toBeCloseTo(4 / 6, 10);
	});

	it("empty against empty is 1; one empty is 0", () => {
		expect(tokenDice([], [])).toBe(1);
		expect(tokenDice(["a"], [])).toBe(0);
	});
});

describe("stringSimilarity — plain value text", () => {
	it("identical text is 1 (case/space insensitive)", () => {
		expect(stringSimilarity("1px  Solid", "1px solid")).toBe(1);
	});

	it("a changed word in a multi-word value is partial", () => {
		const share = stringSimilarity("1px solid red", "1px solid blue");
		expect(share).toBeGreaterThan(0);
		expect(share).toBeLessThan(1);
	});

	it("unrelated values are 0", () => {
		expect(stringSimilarity("flex", "grid")).toBe(0);
	});
});
