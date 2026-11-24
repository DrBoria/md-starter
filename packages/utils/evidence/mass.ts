// ── EVIDENCE MASS ───────────────────────────────────────────────────────────
//
// "How many independent pieces of evidence do I actually have?" — the question a
// share can never answer. One observed element is worth 1.0; a run of identical
// adjacent elements is worth less than its length (they are one habit); the
// pieces add up.
//
// The VERDICT then needs evidence MASS, not share: a pair with 1–2 observed
// elements is never enough, however perfectly they correspond. This is the law
// that keeps a couple of repeating elements from ever proving duplication.

import type { Observation, RunOptions } from "./types.js";
import { runDiscount, runIndices } from "./runs.js";

/**
 * The sum of the run-discounted UNIT observations: every observation is worth
 * 1.0 before the discount, so
 *
 *   · three identical adjacent same-form observations ≈ 1 + 0.5 + 0.25 = 1.75,
 *     NOT 3;
 *   · three observations of different forms keep full weight = 3;
 *   · three same-form observations scattered apart (gap > 1) keep 3 as well,
 *     because a gap restarts the run.
 *
 * The walk is the same one `runPieces` uses (shared `runIndices`), only with the
 * unit reliability — a single source of truth for where a run restarts.
 */
const effectiveMass = (observations: readonly Observation[], options: RunOptions = {}): number => runIndices(observations).reduce((mass, run) => mass + runDiscount(run, options), 0);

/** Has the pair accumulated at least `minPieces` independent pieces? */
const hasEnoughEvidence = (mass: number, minPieces: number): boolean => mass >= minPieces;

export { effectiveMass, hasEnoughEvidence };
