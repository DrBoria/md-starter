// ── DIVERSITY > QUANTITY ────────────────────────────────────────────────────
//
// The k-th observation of the SAME kind in one contiguous RUN counts for less
// than the one before it. A pile of five identical same-form observations on
// adjacent positions is one habit, not five facts; two DIFFERENT kinds are worth
// more than that pile. The decay is geometric so a long run stops contributing
// instead of merely tapering, and a run that scatters through the sequence (a
// position between each observation) resets to full weight.

import { saturate } from "./accumulate.js";
import type { Observation, RunOptions } from "./types.js";

/**
 * The default geometric decay of one step inside a same-form run. It lives HERE,
 * in the generic core, so no caller's constant table can silently change the
 * arithmetic other consumers run.
 */
const DEFAULT_RUN_DECAY = 0.5;

/** An observation reduced to its two facts: where it is, and what kind it is. */
interface Located {
	readonly position: number;
	readonly form: string | null;
}

/** An observation may be given as a bare position or as `{ position, form }`. */
const locate = (observation: Observation): Located => (typeof observation === "number" ? { position: observation, form: null } : { position: observation.position, form: observation.form });

/** Two observations of the same KNOWN form; an unknown form never breaks a run. */
const sameForm = (left: Located, right: Located): boolean => left.form === null || right.form === null || left.form === right.form;

/**
 * The run index of every observation, in position order.
 *
 * A run is a stretch of ADJACENT observations (gap ≤ 1) that share the same
 * `form` — so a chain of DIFFERENT forms keeps full weight, while five
 * same-form observations on consecutive positions are discounted. A gap or a
 * change of form restarts the run at index 0.
 *
 * Shared by `runPieces` (weighted pieces) and `effectiveMass` (unit pieces) so
 * both read runs exactly the same way. Internal: not part of the public API.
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
 * The k-th observation of a run is worth `decay^k` of the first one.
 *
 * `decay` is the RETENTION factor: 1 means no discount, 0 means everything
 * after the first observation of a run is worth nothing. Both `RUN_DECAY` and
 * `runDecay` are read; the UPPER_SNAKE spelling wins when both are given, so a
 * caller's historical `{ RUN_DECAY }` override is honoured again.
 */
const runDiscount = (index: number, limits: RunOptions = {}): number => Math.pow(limits.RUN_DECAY ?? limits.runDecay ?? DEFAULT_RUN_DECAY, Math.max(0, index));

/**
 * One piece per observation, already discounted by its position in a run.
 *
 * Each piece is `saturate(1, weight) × discount`: the reliability of one match
 * of that kind, decayed by how far into its run the observation sits. The
 * pieces are in position order.
 */
const runPieces = (observations: readonly Observation[], weight: number, limits: RunOptions = {}): number[] => {
	const one = saturate(1, weight);

	return runIndices(observations).map((run) => one * runDiscount(run, limits));
};

export { DEFAULT_RUN_DECAY, runIndices, runDiscount, runPieces };
