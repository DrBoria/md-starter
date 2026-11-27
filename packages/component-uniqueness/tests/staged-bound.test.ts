import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { matchSignals, matchSignalsReference } = require("../dist/matcher/index.js");
const { getFrameworkMatcher } = require("../dist/matcher/framework/index.js");
const { alignTrees, structureScoreUpperBound } = require("../dist/matcher/structure.js");
const { decide } = require("../dist/decision-maker.js");

const frameworkMatcher = getFrameworkMatcher("react");

// The ceiling the matcher carries for the structure group: `score ≤ min/max` of
// the two flattened node lists. Only the full-tree mode has it, and only a proof
// makes it legal to skip the O(n·m) alignment — so the tests below check the
// inequality against the real alignment and check that every skipped pair is a
// pair `decide` could not have reported.
const node = (tag: string, css: Record<string, string> = {}, text?: string, children: any[] = []) => ({
	tag,
	css,
	text,
	interactive: false,
	children,
});

const component = (name: string, tree: any, path = `tests/NOT_duplicates/${name}.tsx`) => ({
	name,
	path,
	partial: false,
	dom: { tree, available: true },
	framework: { props: [], events: [], names: [], usages: [], open: false },
	a11y: [],
	rawClasses: [],
});

const ctx = (canonNames: string[]) => ({ canonNames, frameworkMatcher });

// The staged matcher computes the groups cheapest-first, so the signals object
// carries a different KEY ORDER; the values are what must coincide.
const ORDER = ["name", "structure", "styles", "behavior", "a11y", "framework"];
const canon = (signals: any) => JSON.stringify(ORDER.map((key) => [key, signals[key]]));

// Deterministic pseudo-randomness (LCG): a fixed seed makes the sweep reproducible.
const lcg = (seed: number) => {
	let state = seed >>> 0;

	return () => {
		state = (state * 1664525 + 1013904223) >>> 0;

		return state / 0x100000000;
	};
};

const randomTree = (rand: () => number, size: number, css: Record<string, string>) => {
	let remaining = size;
	const build = (tag: string): any => {
		remaining -= 1;
		const children: any[] = [];
		while (remaining > 0 && rand() < 0.6) {
			const tags = ["div", "span", "section", "button", "p"];
			children.push(build(tags[Math.floor(rand() * tags.length)]));
		}

		return node(tag, { ...css }, rand() < 0.3 ? "text" : undefined, children);
	};

	return build("div");
};

describe("staged structure ceiling — a skipped alignment is a pair without a verdict", () => {
	it("the ceiling is an upper bound on the real alignment score", () => {
		const rand = lcg(20260226);
		for (let step = 0; step < 120; step += 1) {
			const css = { display: "flex", color: step % 3 === 0 ? "#111" : "#222" };
			const left = randomTree(rand, 1 + Math.floor(rand() * 40), css);
			const right = randomTree(rand, 1 + Math.floor(rand() * 40), css);
			const aligned = alignTrees(left, right).score;
			const ceiling = structureScoreUpperBound({ dom: { tree: left } }, { dom: { tree: right } });
			expect(aligned).toBeLessThanOrEqual(ceiling + 1e-12);
		}
	});

	it("skips the alignment of a pair the reference cannot report", () => {
		// Twelve sibling nodes against two: the ceiling is 2/12, and every cheap group
		// is empty (other name, other classes, no events, no a11y, no props).
		const big = component(
			"Toolbar",
			node("div", { display: "flex" }, undefined, [
				node("span", { color: "#111" }),
				node("span", { color: "#222" }),
				node("span", { color: "#333" }),
				node("span", { color: "#444" }),
				node("span", { color: "#555" }),
				node("span", { color: "#666" }),
				node("span", { color: "#777" }),
				node("span", { color: "#888" }),
				node("span", { color: "#999" }),
				node("span", { color: "#aaa" }),
				node("span", { color: "#bbb" }),
				node("span", { color: "#ccc" }),
			]),
		);
		const small = component("Chip", node("div", { display: "grid" }, undefined, [node("p", { color: "#000" })]));
		const result = matchSignals(big, small, ctx(["Chip"]));
		const reference = matchSignalsReference(big, small, ctx(["Chip"]));
		expect(result.pruned).toBe(true);
		expect(decide(big, small, { signals: reference, thresholds: { error: 0.4, warn: 0.2 } }).tier).toBeNull();
	});

	it("keeps a near-identical pair and reports exactly the reference signals", () => {
		const tree = node("div", { display: "flex" }, undefined, [
			node("span", { color: "#111" }),
			node("span", { color: "#222" }),
		]);
		const left = component("Card", tree);
		const right = component("CardView", JSON.parse(JSON.stringify(tree)), "tests/NOT_duplicates/CardView.tsx");
		const result = matchSignals(left, right, ctx(["CardView"]));
		expect(result.pruned).toBe(false);
		expect(canon(result.signals)).toBe(canon(matchSignalsReference(left, right, ctx(["CardView"]))));
		// The pair is kept (its ceiling is 1) and its structure really is a copy: the
		// staged path must not have touched a group it could not bound.
		expect(result.signals.structure.score).toBeGreaterThan(0.5);
	});

	it("never prunes a pair the reference reports, and keeps identical signals otherwise", () => {
		const rand = lcg(20260101);
		let pruned = 0;
		let reported = 0;
		for (let step = 0; step < 400; step += 1) {
			const sizeA = 1 + Math.floor(rand() * 30);
			const sizeB = 1 + Math.floor(rand() * 30);
			const cssA = { display: "flex", color: step % 2 === 0 ? "#111" : "#333", gap: `${step % 4}px` };
			const cssB = step % 3 === 0 ? cssA : { display: "block", color: "#444" };
			const left = component(`Cand${step}`, randomTree(rand, sizeA, cssA));
			const right = component(step % 2 === 0 ? "Canon" : `Cand${step}`, randomTree(rand, sizeB, cssB));
			const names = [right.name];
			const reference = matchSignalsReference(left, right, ctx(names));
			const tier = decide(left, right, { signals: reference, thresholds: { error: 0.4, warn: 0.2 } }).tier;
			if (tier) reported += 1;
			const result = matchSignals(left, right, ctx(names));
			if (result.pruned) {
				pruned += 1;
				expect(tier).toBeNull();
			} else {
				expect(canon(result.signals)).toBe(canon(reference));
			}
		}
		// A sweep where nothing is skipped would prove nothing: the ceiling must both
		// prune (most random pairs are structurally unrelated) and keep (a few are).
		expect(pruned).toBeGreaterThan(0);
		expect(pruned).toBeLessThan(400);
		expect(reported).toBeGreaterThan(0);
	});
});
