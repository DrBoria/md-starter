import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { matchSignalsReference } = require("../dist/matcher/index.js");
const { getFrameworkMatcher } = require("../dist/matcher/framework/index.js");
const { decide } = require("../dist/decision-maker.js");

const frameworkMatcher = getFrameworkMatcher("react");

const makePart = (props: string[], usages: any[] = []) => ({
	name: "Hint",
	path: "tests/NOT_duplicates/HintList.tsx",
	partial: true,
	dom: { tree: { tag: "div", css: {}, children: [] }, available: true },
	framework: { props, events: [], names: [], usages, open: false },
	a11y: [],
	rawClasses: [],
});

const makeOpenCanon = (name: string) => ({
	name,
	path: `tests/NOT_duplicates/${name}.tsx`,
	partial: false,
	dom: { tree: { tag: "div", css: {}, children: [] }, available: true },
	framework: { props: [], events: [], names: [], usages: [], open: true },
	a11y: [],
	rawClasses: [],
});

describe("open passthrough canonical (framework=1.00 regression)", () => {
	it("does not inherit the candidate's usages into an open canonical", () => {
		const candidate = makePart(["className", "data-index"], [{ name: "Button", props: ["onClick"], line: 3 }]);
		const canon = makeOpenCanon("Passthrough");
		const signals = matchSignalsReference(candidate, canon, { canonNames: ["Passthrough"], frameworkMatcher });

		expect(signals.framework.evidence.canonicalUsages).toEqual([]);
		expect(signals.framework.score).toBe(0);
	});

	it("scores an unrelated prop-bearing part against an open canonical as not a duplicate", () => {
		const candidate = makePart(["className", "data-index"], [{ name: "Button", props: ["onClick"], line: 3 }]);
		const canon = makeOpenCanon("Passthrough");
		const signals = matchSignalsReference(candidate, canon, { canonNames: ["Passthrough"], frameworkMatcher });
		const decision = decide(candidate, canon, { signals, weights: {}, thresholds: { error: 0.4, warn: 0.2 } });

		// The candidate is a one-node PART (not a whole component): the smallDom
		// mass gate forbids a duplicate verdict, so it can never be an error. A
		// partial candidate may still surface as a similar-tier recommendation —
		// the same path raw-HTML suggestions use — so the core guarantee asserted
		// here is "open canonical never yields a duplicate".
		expect(decision.isError).toBe(false);
		expect(decision.tier).not.toBe("error");
		expect(decision.vetoes).toContain("smallDom");
	});

	it("still matches a part against a non-open canonical that uses the same component", () => {
		const candidate = makePart(["className", "data-index"], [{ name: "Box", props: ["className"], line: 3 }]);
		const canon = {
			...makeOpenCanon("Box"),
			framework: {
				props: ["className", "data-index"],
				events: [],
				names: [],
				usages: [{ name: "Box", props: ["className"], line: 5 }],
				open: false,
			},
		};
		const signals = matchSignalsReference(candidate, canon, { canonNames: ["Box"], frameworkMatcher });

		expect(signals.framework.evidence.canonicalUsages).toEqual(["Box"]);
		expect(signals.framework.score).toBeGreaterThan(0);
	});
});
