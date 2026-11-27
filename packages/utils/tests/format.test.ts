import { describe, expect, it } from "vitest";

import { percent, shareLabel } from "../format/index.js";

describe("percent — a share written for people", () => {
	it("rounds to whole percents without a rule", () => {
		expect(percent(0.6)).toBe("60");
		expect(percent(0.125)).toBe("13");
		expect(percent(0)).toBe("0");
		expect(percent(1)).toBe("100");
	});

	it("treats a non-finite value as 0", () => {
		expect(percent(Number.NaN)).toBe("0");
	});

	it("caps and keeps one decimal at the top of the range when told to", () => {
		expect(percent(1, { cap: 99.9, decimalsFrom: 99 })).toBe("99.9");
		expect(percent(0.99999, { cap: 99.9, decimalsFrom: 99 })).toBe("99.9");
		expect(percent(0.999, { cap: 99.9, decimalsFrom: 99 })).toBe("99.9");
		expect(percent(1, { cap: 99.9, decimalsFrom: 99 })).not.toContain("100");
	});

	it("prints whole percents below the decimal threshold", () => {
		expect(percent(0.6, { cap: 99.9, decimalsFrom: 99 })).toBe("60");
		expect(percent(0, { cap: 99.9, decimalsFrom: 99 })).toBe("0");
	});
});

describe("shareLabel — one item with the share it covers", () => {
	const asPercent = (share: number): string => percent(share, { cap: 99.9, decimalsFrom: 99 });

	it("prints the bare word at a whole share", () => {
		expect(shareLabel("alpha", 1, asPercent)).toBe("alpha");
	});

	it("adds the percent when the share is partial", () => {
		expect(shareLabel("alpha", 0.6, asPercent)).toBe("alpha · 60%");
	});

	it("clamps a share outside [0, 1]", () => {
		expect(shareLabel("alpha", 2, asPercent)).toBe("alpha");
		expect(shareLabel("alpha", -1, asPercent)).toBe("alpha · 0%");
	});
});
