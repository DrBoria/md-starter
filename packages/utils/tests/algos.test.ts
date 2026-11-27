import { describe, expect, it } from "vitest";

import {
	containmentJoin,
	createInvertedIndex,
	createPairTable,
	createStagedBound,
	createUnionFind,
	hash32,
} from "../algos/index";

// Deterministic pseudo-randomness: a fixed seed makes every property test below
// reproducible, and a failure can be re-run exactly.
const prng = (seed: number) => {
	let state = seed >>> 0;

	return () => {
		state = (state + 0x6d2b79f5) >>> 0;
		let t = state;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);

		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
};

const pairsOf = (pairs: { subset: number; superset: number }[]) =>
	pairs.map(({ subset, superset }) => `${subset}<${superset}`).sort();

describe("hash32 — a stable handle, not an identity", () => {
	it("matches the FNV-1a reference vectors", () => {
		expect(hash32("")).toBe(2166136261);
		expect(hash32("a")).toBe(3826002220);
		expect(hash32("abc")).toBe(440920331);
		expect(hash32("foobar")).toBe(3214735720);
	});

	it("stays an unsigned 32-bit integer for every input", () => {
		for (const text of ["\u0000", "español", "🙂🙂", "x".repeat(5000), "a\uFFFFb"]) {
			const hash = hash32(text);
			expect(Number.isInteger(hash)).toBe(true);
			expect(hash).toBeGreaterThanOrEqual(0);
			expect(hash).toBeLessThanOrEqual(0xffffffff);
		}
	});

	it("is a pure function of the text", () => {
		expect(hash32("duplicate")).toBe(hash32("duplicate"));
		expect(hash32("duplicate")).toBe(hash32(["dup", "licate"].join("")));
		expect(hash32("a")).not.toBe(hash32("b"));
	});
});

describe("createInvertedIndex — feature → ids, and the pairs they imply", () => {
	const build = () => {
		const index = createInvertedIndex();
		index.addAll([1, 2, 3], 10);
		index.addAll([2, 3], 11);
		index.addAll([3, 4], 12);

		return index;
	};

	it("returns postings ascending and deduplicated, whatever order adds arrive in", () => {
		const index = createInvertedIndex();
		index.add(7, 3);
		index.add(7, 1);
		index.add(7, 3);

		expect(index.postings(7)).toEqual([1, 3]);
		expect(index.postings(99)).toEqual([]);
	});

	it("addAll is idempotent and remove takes a single registration away", () => {
		const index = build();
		index.addAll([1, 2], 10);
		expect(index.postings(1)).toEqual([10]);
		index.remove(1, 10);
		expect(index.postings(1)).toEqual([]);
		// An emptied feature is dropped, so the feature count follows the data.
		expect(index.featureCount()).toBe(3);
		index.remove(1, 10);
		expect(index.featureCount()).toBe(3);
	});

	it("counts the pair walk it will perform", () => {
		const index = createInvertedIndex();
		index.addAll([1], 0);
		index.addAll([1], 1);
		index.addAll([1], 2);
		index.addAll([2], 3);

		expect(index.pairCount()).toBe(3);
	});

	it("visits a pair once per shared feature, and only for shared features", () => {
		const index = build();
		const visits: string[] = [];
		index.forEachCooccurrence((a, b, feature) => visits.push(`${a}-${b}:${feature}`));

		expect(visits).toEqual(["10-11:2", "10-11:3", "10-12:3", "11-12:3"]);
	});

	it("reports the same pairs a brute-force intersection finds", () => {
		const rand = prng(7);
		for (let seed = 0; seed < 20; seed += 1) {
			const features = new Map<number, Set<number>>();
			const index = createInvertedIndex();
			const count = 3 + Math.floor(rand() * 8);
			for (let id = 0; id < count; id += 1) {
				const set = new Set<number>();
				for (let feature = 0; feature < 12; feature += 1) if (rand() < 0.3) set.add(feature);
				features.set(id, set);
				index.addAll(set, id);
			}

			const walked = new Set<string>();
			index.forEachCooccurrence((a, b) => walked.add(`${a}-${b}`));
			const expected = new Set<string>();
			for (let a = 0; a < count; a += 1) {
				for (let b = a + 1; b < count; b += 1) {
					const shared = [...features.get(a)!].some((feature) => features.get(b)!.has(feature));
					if (shared) expected.add(`${a}-${b}`);
				}
			}

			expect([...walked].sort()).toEqual([...expected].sort());
		}
	});
});

describe("containmentJoin — every (subset, superset) pair, prefix-filtered", () => {
	const bruteForce = (sets: { id: number; elements: number[] }[], minSize: number, strict: boolean) => {
		const out: string[] = [];
		const members = sets.map((set) => ({ id: set.id, set: new Set(set.elements), size: new Set(set.elements).size }));
		for (const small of members) {
			for (const big of members) {
				if (small.id === big.id) continue;
				if (small.size < minSize) continue;
				if (strict && small.size >= big.size) continue;
				if (small.size > big.size) continue;
				// Two sets of the same size that contain each other are ONE unordered
				// pair: the join reports it once, from the later (larger-id) record.
				if (small.size === big.size && small.id < big.id) continue;
				if (![...small.set].every((element) => big.set.has(element))) continue;
				out.push(`${small.id}<${big.id}`);
			}
		}

		return out.sort();
	};

	it("finds containment regardless of input order and size spread", () => {
		const sets = [
			{ id: 1, elements: [1, 2, 3, 4] },
			{ id: 2, elements: [1, 2] },
			{ id: 3, elements: [9] },
			{ id: 4, elements: [1, 2, 3] },
			{ id: 5, elements: [] },
		];

		expect(pairsOf(containmentJoin(sets, { minSize: 2 }))).toEqual(["2<1", "2<4", "4<1"]);
	});

	it("ignores repeated elements on both sides", () => {
		const sets = [
			{ id: 1, elements: [1, 1, 2, 2, 3] },
			{ id: 2, elements: [2, 1] },
		];

		expect(pairsOf(containmentJoin(sets, { minSize: 2 }))).toEqual(["2<1"]);
	});

	it("never reports a set as a proper subset of itself", () => {
		const sets = [
			{ id: 1, elements: [1, 2] },
			{ id: 2, elements: [2, 1, 2] },
		];

		expect(containmentJoin(sets, { minSize: 1 })).toEqual([]);
		// The later record is the one that probes, so it is the reported `subset`
		// side; the pair itself appears exactly once.
		expect(pairsOf(containmentJoin(sets, { minSize: 1, strict: false }))).toEqual(["2<1"]);
	});

	it("agrees with brute force on random sets, for every minSize and both strictnesses", () => {
		const rand = prng(11);
		for (let round = 0; round < 25; round += 1) {
			const sets = Array.from({ length: 4 + Math.floor(rand() * 10) }, (_unused, id) => ({
				id,
				elements: Array.from({ length: Math.floor(rand() * 6) }, () => Math.floor(rand() * 5)),
			}));
			for (const minSize of [1, 2, 3]) {
				for (const strict of [true, false]) {
					expect(pairsOf(containmentJoin(sets, { minSize, strict }))).toEqual(bruteForce(sets, minSize, strict));
				}
			}
		}
	});

	it("rejects a minSize that is not a positive integer", () => {
		const sets = [
			{ id: 1, elements: [1, 2] },
			{ id: 2, elements: [1] },
		];

		for (const minSize of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
			expect(() => containmentJoin(sets, { minSize })).toThrow(RangeError);
		}
	});

	it("keeps a pair that only the prefix of the larger set reveals", () => {
		// The subset shares nothing with the larger set's tail; the prefix filter is
		// what keeps the pair alive, so a broken prefix length shows up here.
		const sets = [
			{ id: 1, elements: [0, 1, 2, 3, 4, 5, 6, 7] },
			{ id: 2, elements: [0, 7] },
		];

		expect(pairsOf(containmentJoin(sets, { minSize: 2 }))).toEqual(["2<1"]);
	});
});

describe("createUnionFind — dense-id equivalence classes", () => {
	it("merges transitively and reports classes stably", () => {
		const classes = createUnionFind(6);
		classes.union(1, 3);
		classes.union(3, 5);
		classes.union(0, 2);

		expect(classes.groups()).toEqual([[0, 2], [1, 3, 5], [4]]);
		expect(classes.groupCount()).toBe(3);
		expect(classes.connected(1, 5)).toBe(true);
		expect(classes.connected(0, 1)).toBe(false);
		expect(classes.size()).toBe(6);
	});

	it("reports a merge only when two classes actually join", () => {
		const classes = createUnionFind(3);
		expect(classes.union(0, 1)).toBe(true);
		expect(classes.union(1, 0)).toBe(false);
		expect(classes.union(0, 1)).toBe(false);
		expect(classes.groupCount()).toBe(2);
	});

	it("survives a long chain of merges without recursion", () => {
		const classes = createUnionFind(5000);
		for (let id = 0; id < 4999; id += 1) classes.union(id, id + 1);

		expect(classes.groupCount()).toBe(1);
		expect(classes.find(0)).toBe(classes.find(4999));
	});
});

// ── createPairTable — the vocabulary as a lookup ────────────────────────────
describe("createPairTable — two labels, one lookup", () => {
	const groups = [
		["template", "bin"],
		["cond", "if", "try"],
		["var", "assign"],
	];
	const table = createPairTable(groups);

	it("answers exactly what a group scan answers, for every label pair", () => {
		const labels = ["template", "bin", "cond", "if", "try", "var", "assign", "call", "unknown", ""];
		const scan = (a: string, b: string) => groups.some((group) => group.includes(a) && group.includes(b));
		for (const a of labels) {
			for (const b of labels) expect(table.same(a, b)).toBe(scan(a, b));
		}
	});

	it("keeps the self-match a group scan gives a grouped label", () => {
		expect(table.same("if", "if")).toBe(true);
		expect(table.same("call", "call")).toBe(false);
		expect(table.same("if", "cond")).toBe(true);
		expect(table.same("if", "template")).toBe(false);
	});

	it("is symmetric and lists partners in group order, itself excluded", () => {
		expect(table.same("try", "cond")).toBe(true);
		expect(table.same("cond", "try")).toBe(true);
		expect(table.partners("if")).toEqual(["cond", "try"]);
		expect(table.family("bin")).toEqual(["bin", "template"]);
		expect(table.partners("call")).toEqual([]);
		expect(table.family("call")).toEqual(["call"]);
	});

	it("merges a label's groups without making the match transitive", () => {
		// `b` bridges two groups, so its own family is both of them…
		const merged = createPairTable([
			["a", "b"],
			["b", "c"],
		]);
		expect(merged.partners("b")).toEqual(["a", "c"]);
		expect(merged.family("a")).toEqual(["a", "b"]);
		// …but `a` and `c` never appear in one group, so they are NOT the same fact
		// (exactly what `groups.some(g => g.includes(a) && g.includes(b))` answers).
		expect(merged.same("a", "c")).toBe(false);
		expect(merged.same("a", "b")).toBe(true);
		expect(merged.same("c", "b")).toBe(true);
	});

	it("returns the same arrays on every call (no allocation per lookup)", () => {
		expect(table.partners("if")).toBe(table.partners("if"));
		expect(table.family("if")).toBe(table.family("if"));
	});
});

// ── createStagedBound — the arithmetic that licenses skipping a group ───────
describe("createStagedBound — cheapest-first, and only on a proof", () => {
	const weights = { cheap: 0.2, middle: 0.3, expensive: 0.5 };
	const floor = 0.65;

	it("bounds an unfolded group at its maximum, never at a guess", () => {
		const bound = createStagedBound({ weights, floor });
		expect(bound.bound()).toBe(1);
		bound.fold("cheap", { score: 0 });
		// (0.2·0 + 0.3·1 + 0.5·1) / 1.0
		expect(bound.bound()).toBeCloseTo(0.8, 12);
		bound.fold("middle", { score: 0 });
		expect(bound.bound()).toBeCloseTo(0.5, 12);
	});

	it("prunes only when even a perfect remainder cannot reach the floor", () => {
		const hopeless = createStagedBound({ weights, floor });
		expect(hopeless.fold("cheap", { score: 0 })).toBe(true);
		expect(hopeless.fold("middle", { score: 0.1 })).toBe(false);

		const borderline = createStagedBound({ weights, floor });
		expect(borderline.fold("cheap", { score: 0.5 })).toBe(true);
		expect(borderline.fold("middle", { score: 0.5 })).toBe(true);
	});

	it("never prunes on the last group: the verdict decides there", () => {
		const bound = createStagedBound({ weights: { only: 1 }, floor: 0.9 });
		expect(bound.fold("only", { score: 0 })).toBe(true);
	});

	it("drops an inapplicable group from the denominator exactly like the verdict", () => {
		const bound = createStagedBound({ weights, floor });
		// The cheap group observed nothing: it leaves the denominator, so the bound
		// of the two remaining groups is 1, not 0.8.
		expect(bound.fold("cheap", { score: 0, applicable: false })).toBe(true);
		expect(bound.bound()).toBe(1);
		// (0.3·0 + 0.5·1) / 0.8 = 0.625 < 0.65 — the same pair would have survived
		// with the cheap group still in the denominator.
		expect(bound.fold("middle", { score: 0 })).toBe(false);
	});

	it("honours groups known to be inapplicable before any stage runs", () => {
		const bound = createStagedBound({ weights, floor, inapplicable: ["expensive"] });
		expect(bound.fold("cheap", { score: 1 })).toBe(true);
		expect(bound.fold("middle", { score: 1 })).toBe(true);
		expect(bound.bound()).toBe(1);
	});

	it("clamps a score above 1 the way the verdict's clamp would", () => {
		const bound = createStagedBound({ weights: { a: 1, b: 1 }, floor: 0.65 });
		expect(bound.fold("a", { score: 7 })).toBe(true);
		expect(bound.bound()).toBe(1);
	});

	it("prunes a NaN score: the verdict's average is NaN and NaN reports nothing", () => {
		const bound = createStagedBound({ weights, floor });
		expect(bound.fold("cheap", { score: Number.NaN })).toBe(false);
	});

	it("lets ±Infinity through the clamp instead of treating it as poison", () => {
		// Infinity is not NaN: unit() maps it to 1 and -Infinity to 0, so the bound
		// stays meaningful.
		const high = createStagedBound({ weights, floor });
		expect(high.fold("cheap", { score: Number.POSITIVE_INFINITY })).toBe(true);
		expect(high.bound()).toBe(1);

		const low = createStagedBound({ weights, floor });
		expect(low.fold("cheap", { score: Number.NEGATIVE_INFINITY })).toBe(true);
		expect(low.bound()).toBeCloseTo(0.8, 12);
	});

	it("refuses a weight that is negative, non-finite or not a number", () => {
		for (const weight of [-0.5, Number.POSITIVE_INFINITY, Number.NaN]) {
			expect(() => createStagedBound({ weights: { a: weight }, floor: 0.5 })).toThrow(RangeError);
		}
		const notNumeric: Record<string, number> = JSON.parse('{"a":"heavy"}');
		expect(() => createStagedBound({ weights: notNumeric, floor: 0.5 })).toThrow(/not a number/);
	});

	it("returns 1 when the weights add up to nothing", () => {
		const bound = createStagedBound({ weights: { a: 0, b: 0 }, floor: 0.5 });
		expect(bound.bound()).toBe(1);
		bound.fold("a", { score: 0 });
		expect(bound.bound()).toBe(1);
	});

	it("throws on an unknown group instead of skipping it", () => {
		const bound = createStagedBound({ weights, floor });
		expect(() => bound.fold("cheep", { score: 1 })).toThrow(/unknown group "cheep"/);
		expect(() => bound.tighten("cheep", 0.2)).toThrow(/unknown group "cheep"/);
	});

	it("keeps a pair whose bound sits exactly on the floor", () => {
		const bound = createStagedBound({ weights: { a: 0.5, b: 0.5 }, floor: 0.5 });
		expect(bound.fold("a", { score: 0 })).toBe(true);
	});

	it("never prunes when the floor cannot be positive", () => {
		const bound = createStagedBound({ weights: { a: 1, b: 1 }, floor: 0 });
		expect(bound.fold("a", { score: 0 })).toBe(true);
	});

	it("tightens a pending group's assumed maximum with a proven ceiling", () => {
		// A ceiling on the expensive group (0.2 here) is what lets the cheap folds
		// prune at all: with the pessimistic 1 the bound would still be 0.8.
		const bound = createStagedBound({ weights, floor });
		bound.tighten("expensive", 0.2);
		expect(bound.bound()).toBeCloseTo(0.6, 12);
		expect(bound.fold("cheap", { score: 0 })).toBe(false);
	});

	it("keeps a tightened group pending: only a computed value counts as folded", () => {
		// Both cheap groups are perfect and the ceiling is high: the pair is not
		// prunable yet, so the last fold must still ask — the group stays pending.
		const bound = createStagedBound({ weights, floor });
		bound.tighten("expensive", 1);
		expect(bound.fold("cheap", { score: 1 })).toBe(true);
		expect(bound.fold("middle", { score: 1 })).toBe(true);
		expect(bound.bound()).toBe(1);
	});

	it("never lets a ceiling raise the assumption, and a computed score overrides it", () => {
		const bound = createStagedBound({ weights: { a: 1, b: 1 }, floor: 0.2 });
		bound.tighten("b", 0.3);
		bound.tighten("b", 1);
		bound.tighten("b", Number.NaN);
		expect(bound.bound()).toBeCloseTo(0.65, 12);
		bound.fold("b", { score: 1 });
		expect(bound.bound()).toBe(1);
	});
});
