import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

// ── THE EVIDENCE-MASS LAW ───────────────────────────────────────────────────
// USER LAW: a component of one or two significant DOM nodes can NEVER be a
// duplicate (or even a similar) of another component, and one or two repeating
// matched elements never prove duplication. These tests pin that law at the
// decision boundary so a future tuning of weights or signals cannot quietly
// resurrect a verdict from evidence that is too thin.

interface DomNode {
	tag: string;
	css: Record<string, unknown>;
	children: DomNode[];
}

interface Candidate {
	name: string;
	path: string;
	partial: boolean;
	dom: { tree: DomNode; available: boolean };
	framework: { props: string[]; events: string[]; names: string[]; usages: unknown[]; open: boolean };
	a11y: unknown[];
	rawClasses: string[];
}

interface Signal {
	score: number;
	evidence?: Record<string, unknown>;
}

type Signals = Record<string, Signal>;

interface Decision {
	tier: string | null;
	isError: boolean;
	confidence: number;
	vetoes: string[];
	mass: number;
}

const { matchSignalsReference } = require("../dist/matcher/index.js") as {
	matchSignalsReference: (
		app: Candidate,
		canon: Candidate,
		ctx: { canonNames: string[]; frameworkMatcher: unknown },
	) => Signals;
};
const { getFrameworkMatcher } = require("../dist/matcher/framework/index.js") as {
	getFrameworkMatcher: (framework: string) => unknown;
};
const { decide } = require("../dist/decision-maker.js") as {
	decide: (
		app: Candidate,
		canon: Candidate,
		ctx: { signals: Signals; weights: Record<string, unknown>; thresholds: { error: number; warn: number } },
	) => Decision;
};

const frameworkMatcher = getFrameworkMatcher("react");

const el = (tag: string, children: DomNode[] = []): DomNode => ({ tag, css: {}, children });

const candidate = (name: string, tree: DomNode): Candidate => ({
	name,
	path: `tests/law/${name}.tsx`,
	partial: false,
	dom: { tree, available: true },
	framework: { props: [], events: [], names: [], usages: [], open: false },
	a11y: [],
	rawClasses: [],
});

/** Run the real matcher + decision for two candidate trees. */
const judge = (appTree: DomNode, canonTree: DomNode): Decision => {
	const app = candidate("App", appTree);
	const canon = candidate("Canon", canonTree);
	const signals = matchSignalsReference(app, canon, { canonNames: ["Canon"], frameworkMatcher });

	return decide(app, canon, { signals, weights: {}, thresholds: { error: 0.4, warn: 0.2 } });
};

describe("evidence-mass law (X-H)", () => {
	it("a single-span twin gets no tier", () => {
		const decision = judge(el("span"), el("span"));

		expect(decision.tier).toBeNull();
		expect(decision.isError).toBe(false);
		expect(decision.vetoes).toContain("smallDom");
	});

	it("a two-node twin gets no tier", () => {
		const decision = judge(el("div", [el("span")]), el("div", [el("span")]));

		expect(decision.tier).toBeNull();
		expect(decision.isError).toBe(false);
		expect(decision.vetoes).toContain("smallDom");
	});

	it("three repeating identical adjacent nodes are one habit, not evidence", () => {
		// Four real nodes, but the three matched spans share one adjacent form, so
		// the run-discounted evidence mass stays below MIN_EVIDENCE_PIECES.
		const tree = el("div", [el("span"), el("span"), el("span")]);
		const decision = judge(tree, tree);

		expect(decision.tier).toBeNull();
		expect(decision.isError).toBe(false);
		expect(decision.vetoes).toContain("thinEvidence");
		expect(decision.mass).toBeLessThan(3);
	});

	it("a three-plus node true twin is an error-tier duplicate", () => {
		const tree = el("article", [el("h2"), el("p"), el("footer", [el("a")])]);
		const decision = judge(tree, tree);

		expect(decision.vetoes).toEqual([]);
		expect(decision.mass).toBeGreaterThanOrEqual(3);
		expect(decision.tier).toBe("error");
		expect(decision.isError).toBe(true);
	});
});
