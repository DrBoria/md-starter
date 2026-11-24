import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { analyze } = require("../dist/report/matchers/index.js");
const { SIGNAL_ORDER } = require("../dist/constants.js");

// Phase X-J — the generic guarantee for component-uniqueness.
//
// The component engine has no member-ignore feature (only directory ignores), so
// the `ignoredProperties` bug cannot exist here on a member axis. What CAN go
// wrong generically is a report model re-deriving a comparison the decision did
// not make. This pins the guarantee: every model's score and evidence are the
// decision's own signal values, handed through untouched — the report never
// re-decides.

describe("component report models consume the decision's signals", () => {
	it("every model's score/evidence is the decision's own signal", () => {
		const signals: Record<string, { score: number; evidence: unknown }> = {};
		for (const key of SIGNAL_ORDER) signals[key] = { score: 0.42, evidence: { marker: key } };
		const decision = { signals };
		const left = { name: "LeftCard", dom: { tree: { tag: "div", children: [] } }, framework: {} };
		const right = { name: "RightCard", dom: { tree: { tag: "div", children: [] } }, framework: {} };

		const analysis = analyze(left, right, decision);

		for (const key of SIGNAL_ORDER) {
			const model = analysis[key];
			expect(model).toBeTruthy();
			// The number the board prints is the decision's number, not a new one.
			expect(model.score).toBe(0.42);
			// The evidence is the same object, not a copy or a recomputation.
			expect(model.evidence).toBe(signals[key].evidence);
		}
	});

	it("with no signal a model is null or scores zero — it never invents a comparison", () => {
		const analysis = analyze({ name: "A" }, { name: "B" }, { signals: {} });

		for (const key of SIGNAL_ORDER) {
			const model = analysis[key];
			if (model) expect(model.score ?? 0).toBe(0);
		}
	});
});
