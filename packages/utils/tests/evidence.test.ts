import { describe, expect, it } from "vitest";

import {
	combine,
	correspondence,
	coverageScore,
	effectiveMass,
	hasEnoughEvidence,
	meanOf,
	percentOf,
	pieceWord,
	runDiscount,
	runPieces,
	saturate,
} from "../evidence/index";

describe("saturate — evidence accumulates asymptotically", () => {
	it("never reaches certainty from a finite number of matches", () => {
		expect(saturate(1, 0.2)).toBeCloseTo(0.2, 10);
		expect(saturate(10, 0.2)).toBeLessThan(1);
		expect(saturate(1000, 0.2)).toBeCloseTo(1, 10);
	});

	it("is strictly monotone in the number of matches", () => {
		const ladder = [0, 1, 2, 5, 20].map((n) => saturate(n, 0.2));
		for (let i = 1; i < ladder.length; i += 1) expect(ladder[i]).toBeGreaterThan(ladder[i - 1]);
	});

	it("clamps a weight outside [0, 1] and a negative count", () => {
		expect(saturate(3, 2)).toBe(1);
		expect(saturate(-5, 0.2)).toBe(0);
	});
});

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
});

describe("coverageScore — matched weight over the larger side's weight", () => {
	it("is the raw ratio, and zero when nothing was observed", () => {
		expect(coverageScore(4, 4)).toBe(1);
		expect(coverageScore(4, 10)).toBeCloseTo(0.4, 10);
		expect(coverageScore(0, 0)).toBe(0);
	});
});

describe("runDiscount — a same-form run halves per step", () => {
	it("halves by default", () => {
		expect(runDiscount(0)).toBe(1);
		expect(runDiscount(1)).toBe(0.5);
		expect(runDiscount(2)).toBe(0.25);
		expect(runDiscount(3)).toBe(0.125);
	});

	it("honours a custom runDecay and floors a negative index at full weight", () => {
		expect(runDiscount(1, { runDecay: 0.8 })).toBeCloseTo(0.8, 10);
		expect(runDiscount(-3)).toBe(1);
	});

	it("scatters a run when positions are not adjacent", () => {
		const contiguous = runPieces([1, 2, 3, 4, 5], 1);
		const scattered = runPieces([1, 4, 7, 10, 13], 1);
		expect(contiguous).toEqual([1, 0.5, 0.25, 0.125, 0.0625]);
		expect(scattered).toEqual([1, 1, 1, 1, 1]);
	});

	it("resets the run when the form changes", () => {
		expect(runPieces([{ position: 1, form: "a" }, { position: 2, form: "b" }, { position: 3, form: "a" }], 1)).toEqual([1, 1, 1]);
	});
});

describe("effectiveMass — evidence mass, not share", () => {
	it("is zero for no observations", () => {
		expect(effectiveMass([])).toBe(0);
	});

	it("one observation is 1.0 before any discount", () => {
		expect(effectiveMass([{ position: 7, form: null }])).toBe(1);
		expect(effectiveMass([7])).toBe(1);
	});

	it("two adjacent same-form observations are 1.5", () => {
		const mass = effectiveMass([{ position: 1, form: "x" }, { position: 2, form: "x" }]);
		expect(mass).toBeCloseTo(1.5, 10);
	});

	it("three adjacent same-form observations are 1.75, not 3", () => {
		const mass = effectiveMass([{ position: 1, form: "x" }, { position: 2, form: "x" }, { position: 3, form: "x" }]);
		expect(mass).toBeCloseTo(1.75, 10);
		expect(mass).toBeLessThan(3);
	});

	it("two adjacent observations of DIFFERENT forms keep full weight", () => {
		const mass = effectiveMass([{ position: 1, form: "x" }, { position: 2, form: "y" }]);
		expect(mass).toBeCloseTo(2, 10);
	});

	it("three observations of different forms are 3", () => {
		expect(effectiveMass([{ position: 1, form: "x" }, { position: 2, form: "y" }, { position: 3, form: "z" }])).toBeCloseTo(3, 10);
	});

	it("same-form observations scattered by a gap keep full weight", () => {
		const mass = effectiveMass([{ position: 1, form: "x" }, { position: 4, form: "x" }, { position: 7, form: "x" }]);
		expect(mass).toBeCloseTo(3, 10);
	});

	it("honours a custom runDecay", () => {
		const mass = effectiveMass([{ position: 1, form: "x" }, { position: 2, form: "x" }], { runDecay: 1 });
		expect(mass).toBeCloseTo(2, 10);
	});
});

describe("run-decay option spellings — RUN_DECAY and runDecay are interchangeable", () => {
	const three = [{ position: 1, form: "x" }, { position: 2, form: "x" }, { position: 3, form: "x" }];

	it("{ RUN_DECAY } is actually READ (the UPPER_SNAKE override is not ignored)", () => {
		// The historical bug: a caller's `{ RUN_DECAY: 0 }` silently fell back to
		// the 0.5 default. Reading it must produce a maximal discount, not 0.5.
		expect(runDiscount(1, { RUN_DECAY: 0 })).toBe(0);
		expect(runDiscount(1)).toBe(0.5);
		expect(effectiveMass(three, { RUN_DECAY: 0 })).toBeCloseTo(1, 10);
	});

	it("{ RUN_DECAY: 1 } disables the discount (three same-form observations weigh 3)", () => {
		expect(runDiscount(2, { RUN_DECAY: 1 })).toBe(1);
		expect(runPieces([1, 2, 3], 1, { RUN_DECAY: 1 })).toEqual([1, 1, 1]);
		expect(effectiveMass(three, { RUN_DECAY: 1 })).toBeCloseTo(3, 10);
	});

	it("{ runDecay } behaves identically to { RUN_DECAY }", () => {
		expect(runDiscount(2, { runDecay: 1 })).toBe(1);
		expect(runPieces([1, 2, 3], 1, { runDecay: 1 })).toEqual([1, 1, 1]);
		expect(effectiveMass(three, { runDecay: 1 })).toBeCloseTo(3, 10);
		expect(effectiveMass(three, { runDecay: 0 })).toBeCloseTo(1, 10);
	});

	it("when both are present the UPPER_SNAKE RUN_DECAY wins", () => {
		// RUN_DECAY wins over runDecay in either direction.
		expect(runDiscount(2, { RUN_DECAY: 1, runDecay: 0 })).toBe(1);
		expect(runDiscount(2, { RUN_DECAY: 0, runDecay: 1 })).toBe(0);
		expect(effectiveMass(three, { RUN_DECAY: 1, runDecay: 0 })).toBeCloseTo(3, 10);
		expect(effectiveMass(three, { RUN_DECAY: 0, runDecay: 1 })).toBeCloseTo(1, 10);
	});
});

describe("hasEnoughEvidence — the 1/2/3 boundaries", () => {
	const MIN = 3;

	it("a repeated run of 1.75 mass is never enough", () => {
		const mass = effectiveMass([{ position: 1, form: "x" }, { position: 2, form: "x" }, { position: 3, form: "x" }]);
		expect(hasEnoughEvidence(mass, MIN)).toBe(false);
	});

	it("two pieces are not enough, three are (the boundary is inclusive)", () => {
		expect(hasEnoughEvidence(2, MIN)).toBe(false);
		expect(hasEnoughEvidence(3, MIN)).toBe(true);
		expect(hasEnoughEvidence(3.0001, MIN)).toBe(true);
	});

	it("a run of two identical pieces (1.5) stays below the floor", () => {
		expect(hasEnoughEvidence(effectiveMass([{ position: 0, form: "x" }, { position: 1, form: "x" }]), MIN)).toBe(false);
	});
});

describe("meanOf — rows weighted by their count", () => {
	it("a stack of 1/1 rows cannot outvote one 20/20 row", () => {
		expect(meanOf([{ confidence: 1, count: 1 }, { confidence: 1, count: 1 }, { confidence: 0, count: 20 }])).toBeCloseTo(2 / 22, 10);
	});

	it("no items is no evidence", () => {
		expect(meanOf([])).toBe(0);
	});
});

describe("percentOf — asymptotic, never says 100", () => {
	it("rounds to one decimal at the top of the range", () => {
		expect(percentOf(0.99999)).toBe("99.9");
		expect(percentOf(0.999)).toBe("99.9");
	});

	it("never prints 100, even for a perfect share", () => {
		expect(percentOf(1)).not.toBe("100");
		expect(percentOf(1)).not.toContain("100");
	});

	it("prints whole percents below the top of the range", () => {
		expect(percentOf(0.6)).toBe("60");
		expect(percentOf(0)).toBe("0");
	});
});

describe("correspondence / pieceWord — caption only", () => {
	it("is the share, and zero when nothing was compared", () => {
		expect(correspondence(3, 5)).toBeCloseTo(0.6, 10);
		expect(correspondence(0, 0)).toBe(0);
	});

	it("prints the bare word at a full correspondence", () => {
		expect(pieceWord("x", 4, 4)).toBe("x");
	});

	it("adds the percent when the piece only partly corresponds", () => {
		expect(pieceWord("x", 3, 5)).toBe("x · 60%");
	});
});
