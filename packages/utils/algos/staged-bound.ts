"use strict";

// ── A STAGED UPPER BOUND ON A WEIGHTED AVERAGE ──────────────────────────────
//
// A score is a weight-normalized average of a few group scores
// (`confidence = Σ w_k·s_k / Σ w_k`, groups that observed nothing dropped from
// the denominator). The groups are not equally expensive: the cheap ones cost
// microseconds, the expensive one can cost tens of microseconds per candidate.
//
// So: compute the groups in CHEAPEST-FIRST order and, after each one, ask
// whether the candidate can still reach the reporting floor under the most
// favourable
// outcome of everything not yet computed.
//
//   bound = (Σ_computed w_k·s_k + Σ_uncomputed w_k·1) / Σ_applicable w_k
//
// WHY THAT IS AN UPPER BOUND (the whole proof):
//   · every group score is clamped to [0, 1] by the caller's own clamp, so no
//     uncomputed group can contribute more than its full weight;
//   · adding the missing terms at their MAXIMUM (1) cannot lower the average, so
//     `bound ≥ confidence` for every possible completion;
//   · the denominator is the same set the score uses, because applicability is
//     reported per group and a group that observed nothing leaves the
//     denominator exactly as it does in the score.
// Therefore `bound < floor` ⇒ `confidence < floor` ⇒ no tier can be reported.
//
// What is deliberately NOT here: which groups exist, their weights, the floor,
// and what "applicable" means — all of that is the caller's policy. This module
// owns only the arithmetic and the decision to stop.
//
// `tighten` exists for a group that is expensive enough to skip but whose score
// the caller can CEILING in advance (a cheaper, provable upper bound).
//   · the bound is monotone in the assumed maxima, so replacing the pessimistic
//     1 by a proven ceiling keeps `bound ≥ confidence` for every completion;
//   · a ceiling is NOT a computed value: the group stays pending, so the last
//     real fold still asks the question.

export type BoundOutcome = {
	/** The group's score, clamped by the caller's own clamp exactly as the score clamps it. */
	readonly score: number;
	/** False when the group observed nothing and leaves the denominator (the score renormalizes). */
	readonly applicable?: boolean;
};

export type StagedBoundConfig = {
	/** Every group's weight, as the score will use it. Finite and >= 0: a negative or non-numeric weight throws here. */
	readonly weights: Readonly<Record<string, number>>;
	/** The lowest confidence that can still be reported. */
	readonly floor: number;
	/** Groups the caller already knows are inapplicable before any stage runs. */
	readonly inapplicable?: readonly string[];
	/** Safety margin for the float arithmetic; the score's own comparisons are exact. */
	readonly epsilon?: number;
};

export type StagedBound = {
	/**
	 * Fold one computed group in. Returns FALSE when the candidate can no longer
	 * reach the floor, i.e. when the caller may skip whatever it has not computed yet.
	 */
	readonly fold: (key: string, outcome: BoundOutcome) => boolean;
	/** The upper bound of the confidence over every still-possible outcome. */
	readonly bound: () => number;
	/**
	 * State a proven ceiling for a group that has NOT been computed: for every
	 * candidate the caller will skip, `score ≤ upperBound`. Keeps the bound an upper bound and
	 * makes the pending group cheaper to reason about; the group stays pending.
	 */
	readonly tighten: (key: string, upperBound: number) => void;
};

// The score's clamp is `clamp01`; mirrored here so a score outside [0, 1] is
// bounded by what the score would actually use, not by what the caller computed.
const unit = (value: number): number => Math.min(1, Math.max(0, value));

const DEFAULT_EPSILON = 1e-9;

// A weight is a share of the score's denominator, so a negative one makes
// `bound()` stop being an upper bound (the average can then exceed the assumed
// maximum) and a non-number makes it NaN. Both are configuration mistakes, not
// values to reason about at fold time, so they are rejected once, here.
const validateWeights = (weights: Readonly<Record<string, number>>): string[] => {
	const keys = Object.keys(weights);
	for (const key of keys) {
		const weight = weights[key];
		if (typeof weight !== "number") throw new TypeError(`staged bound: the weight of "${key}" is not a number`);
		if (!Number.isFinite(weight) || weight < 0) {
			throw new RangeError(`staged bound: the weight of "${key}" must be finite and >= 0, got ${String(weight)}`);
		}
	}

	return keys;
};

const createStagedBound = (config: StagedBoundConfig): StagedBound => {
	const { weights, floor } = config;
	const epsilon = config.epsilon ?? DEFAULT_EPSILON;
	const keys = validateWeights(weights);
	const known = new Map<string, number>();
	// A proven ceiling for a group that has not been computed; `known` wins once it is.
	const ceilings = new Map<string, number>();
	const excluded = new Set<string>(config.inapplicable ?? []);
	// A NaN group score cannot be bounded: the score averages it into NaN, and
	// every comparison of NaN against a threshold is false, so such a candidate is
	// never reported. Mirrored exactly, never guessed — a NaN score prunes the
	// candidate on the spot. ±Infinity is NOT poison: the score's own clamp turns
	// it into 1/0.
	let poisoned = false;

	// A mistyped group name would otherwise be absorbed silently: the score lands
	// in `known`, the weight is 0, the bound never moves and the caller keeps
	// computing stages it can never prune on. Naming a group that does not exist
	// is a call error.
	const assertKnown = (key: string): void => {
		if (!Object.hasOwn(weights, key)) throw new RangeError(`staged bound: unknown group "${key}"`);
	};

	const weightOf = (key: string): number => (excluded.has(key) ? 0 : (weights[key] ?? 0));

	const bound = (): number => {
		if (poisoned) return 0;
		let total = 0;
		let covered = 0;
		for (const key of keys) {
			const weight = weightOf(key);
			if (weight === 0) continue;
			total += weight;
			// An unfolded group is assumed to score its MAXIMUM (1): the bound must
			// hold for every completion, not for the likely one.
			covered += weight * (known.get(key) ?? ceilings.get(key) ?? 1);
		}

		// A zero total means the denominator is empty: nothing left can lower the
		// average, so the bound is its maximum. Returning 0 here would claim the
		// candidate is hopeless when it is entirely unconstrained.
		return total > 0 ? Math.min(1, covered / total) : 1;
	};

	const fold = (key: string, outcome: BoundOutcome): boolean => {
		assertKnown(key);
		if (Number.isNaN(outcome.score)) {
			poisoned = true;

			return false;
		}
		if (outcome.applicable === false) excluded.add(key);
		known.set(key, unit(outcome.score));
		// Once every weighted group is folded the bound IS the confidence, and the
		// caller — not this module — must be the judge: no pruning on the final
		// stage, so a floor that coincides with the confidence keeps its answer.
		const pending = keys.some((other) => weightOf(other) > 0 && !known.has(other));
		if (!pending) return true;

		return bound() >= floor - epsilon;
	};

	const tighten = (key: string, upperBound: number): void => {
		assertKnown(key);
		if (!Number.isFinite(upperBound)) return;
		const current = known.get(key) ?? ceilings.get(key);
		const clamped = unit(upperBound);
		if (current === undefined || clamped < current) ceilings.set(key, clamped);
	};

	return { fold, bound, tighten };
};

export { createStagedBound };
