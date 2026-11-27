// ── DIVERSITY OVER QUANTITY ─────────────────────────────────────────────────
//
// The k-th item of the SAME kind in one contiguous RUN counts for less than the
// one before it. A pile of five identical same-form items on adjacent positions
// is one habit, not five pieces; two DIFFERENT kinds are worth more than that
// pile. The decay is geometric, so a long run stops contributing instead of
// merely tapering, and a run that scatters through the sequence (a position
// between each item) resets to full weight.
//
// The folder stands alone: the weight of one match is spelled out from
// `runIndices` and the clamp, with no import from a sibling folder.

import type { Observation } from "./types.js";

/** An item reduced to its two facts: where it is, and what kind it is. */
interface Located {
	readonly position: number;
	readonly form: string | null;
}

/** An item may be given as a bare position or as `{ position, form }`. */
const locate = (observation: Observation): Located =>
	typeof observation === "number"
		? { position: observation, form: null }
		: { position: observation.position, form: observation.form };

/** Two items of the same KNOWN form; an unknown form never breaks a run. */
const sameForm = (left: Located, right: Located): boolean =>
	left.form === null || right.form === null || left.form === right.form;

/**
 * The run index of every item, in position order.
 *
 * A run is a stretch of ADJACENT items (gap ≤ 1) that share the same `form` — so
 * a chain of DIFFERENT forms keeps full weight, while five same-form items on
 * consecutive positions are discounted. A gap or a change of form restarts the
 * run at index 0.
 *
 * Shared by `runPieces` (weighted pieces) and `effectiveMass` (unit pieces) so
 * both read runs exactly the same way.
 */
const runIndices = (observations: readonly Observation[]): readonly number[] => {
	const sorted = observations.map(locate).sort((left, right) => left.position - right.position);
	const runs: number[] = [];
	let previous: Located | null = null;
	for (const located of sorted) {
		const restarts = previous !== null && (located.position - previous.position > 1 || !sameForm(previous, located));
		runs.push(restarts || previous === null ? 0 : runs[runs.length - 1] + 1);
		previous = located;
	}

	return runs;
};

/**
 * The k-th item of a run is worth `decay^k` of the first one.
 *
 * `decay` is the RETENTION factor: 1 means no discount, 0 means everything
 * after the first item of a run is worth nothing. It has no default on purpose —
 * the caller states its own.
 */
const runDiscount = (index: number, decay: number): number => Math.pow(decay, Math.max(0, index));

/**
 * One piece per item, already discounted by its position in a run.
 *
 * Each piece is `1 - (1 - weight)^1` — the value of one match of that kind —
 * decayed by how far into its run the item sits. The pieces are in position
 * order.
 */
const runPieces = (observations: readonly Observation[], weight: number, decay: number): number[] => {
	const one = 1 - Math.pow(1 - Math.max(0, Math.min(1, weight)), 1);

	return runIndices(observations).map((run) => one * runDiscount(run, decay));
};

export { runIndices, runDiscount, runPieces };
