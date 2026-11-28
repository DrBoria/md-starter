import { describe, expect, it } from "vitest";

import { bytes, fixed, location, percent, shareLabel } from "../format/index.js";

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

	it("appends the sign on request and keeps the placeholder bare", () => {
		expect(percent(0.87, { sign: true })).toBe("87%");
		expect(percent(Number.NaN, { sign: true, missing: "—" })).toBe("—");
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

describe("fixed — a number with a fixed number of decimals", () => {
	it("rounds to two decimals by default", () => {
		expect(fixed(0.8765)).toBe("0.88");
		expect(fixed(1)).toBe("1.00");
		expect(fixed(0.5, 3)).toBe("0.500");
	});

	it("prints the placeholder for a value that is not a number", () => {
		expect(fixed(Number.NaN)).toBe("—");
		expect(fixed(Number.POSITIVE_INFINITY, 2, "n/a")).toBe("n/a");
	});
});

describe("bytes — a size written the way a file manager writes it", () => {
	it("prints kilobytes below one megabyte and megabytes above", () => {
		expect(bytes(1536)).toBe("2 kB");
		expect(bytes(512)).toBe("1 kB");
		expect(bytes(3.5 * 1024 * 1024)).toBe("3.5 MB");
	});
});

describe("location — a place in the source as one line", () => {
	it("prints the path with its line", () => {
		expect(location({ path: "a/b.ts", line: 12 })).toBe("a/b.ts:12");
	});

	it("prints the bare path when the place is a whole file", () => {
		expect(location({ path: "a/b.ts" })).toBe("a/b.ts");
		expect(location({ path: "a/b.ts", line: 0 })).toBe("a/b.ts");
	});

	it("prints a placeholder when there is no place at all", () => {
		expect(location(null)).toBe("—");
		expect(location(undefined)).toBe("—");
	});
});
