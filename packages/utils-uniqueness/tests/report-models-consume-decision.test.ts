import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const { explain } = require("../dist/decision-maker.js");
const { SIGNALS } = require("../dist/report/errorTypes/vocabulary/labels.js");
const { normalizeOptions } = require("../dist/config.js");

const pluginDir = path.resolve(__dirname, "..");

// Phase X-J — the generic guarantee for utils-uniqueness.
//
// utils-uniqueness has NO member-ignore feature: its only ignore axis is
// directory/file level (`ignoreDirs`, `exclude`), applied when files are
// collected. So there is no "decision excluded a member but the model still
// painted it" bug on a member axis here. The report models are PICTURES built
// from the same matcher functions; the verdict NUMBERS the page prints come from
// the decision through `explain`. This pins that: every signal row is the
// decision's own value, and no config option can quietly drop a member from the
// scoring the way `ignoredProperties` would.

describe("utils report numbers are the decision's own", () => {
	it("explain() echoes every signal score straight from the decision", () => {
		const signals: Record<string, { score: number; evidence: unknown }> = {};
		for (const signal of SIGNALS)
			signals[signal.key] = { score: 0.1 + SIGNALS.indexOf(signal) / 10, evidence: { marker: signal.key } };
		const decision = {
			confidence: 0.55,
			tier: "warn",
			isError: false,
			signals,
			weights: Object.fromEntries(SIGNALS.map((s: any) => [s.key, 0.25])),
			thresholds: {},
			vetoes: [],
		};

		const rows = explain(decision).signals;

		expect(rows.map((row: any) => row.key)).toEqual(SIGNALS.map((s: any) => s.key));
		for (const signal of SIGNALS) {
			const row = rows.find((r: any) => r.key === signal.key);
			// The number shown is read from the decision — never re-scored.
			expect(row.score).toBe(signals[signal.key].score);
		}
	});

	it("has no member-ignore option — its ignore axis is files/dirs only", () => {
		const config = normalizeOptions({ root: pluginDir });

		expect(config).not.toHaveProperty("ignoredMembers");
		expect(config).not.toHaveProperty("ignoredProperties");
		expect(config).toHaveProperty("ignoreDirs");
	});
});
