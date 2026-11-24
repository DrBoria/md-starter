import { describe, expect, it } from "vitest";
import { matchesText } from "../../utils/search";

// A TEXT SEARCH filters a list. The pre-rewrite implementation was
// `if (!needle) return true; return haystack.includes(needle)`: an EMPTY needle
// is "no filter", so every row stays. The TS rewrite inverted that case (the
// `!needle` refusal fired first), which emptied every filtered list on first
// paint — the graph's entity list showed 0 rows until the reader typed.

describe("matchesText", () => {
	it("an EMPTY needle admits every haystack — a string, null and undefined", () => {
		expect(matchesText("apps/backend", "")).toBe(true);
		expect(matchesText(null, "")).toBe(true);
		expect(matchesText(undefined, "")).toBe(true);
	});

	it("a needle the haystack contains is admitted, ignoring case", () => {
		expect(matchesText("apps/backend/store.ts", "backend")).toBe(true);
		expect(matchesText("apps/backend/store.ts", "BACKEND")).toBe(true);
		expect(matchesText("apps/backend/store.ts", "Store")).toBe(true);
	});

	it("a needle the haystack does not contain is refused", () => {
		expect(matchesText("apps/backend/store.ts", "frontend")).toBe(false);
	});

	it("a missing haystack cannot contain a needle", () => {
		expect(matchesText(null, "backend")).toBe(false);
		expect(matchesText(undefined, "backend")).toBe(false);
	});
});
