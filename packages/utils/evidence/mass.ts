// ── MASS ────────────────────────────────────────────────────────────────────
//
// "How many independent pieces do I actually have?" — the question a share can
// never answer. One observed item is worth 1.0; a run of identical adjacent
// items is worth less than its length (they are one habit); the pieces add up.
//
// The walk is the same one `runPieces` uses (shared `runIndices`), only with the
// unit weight — one source of truth for where a run restarts.

import { runDiscount, runIndices } from "./runs.js";
import type { Observation } from "./types.js";

/**
 * The sum of the run-discounted UNIT observations: every item is worth 1.0
 * before the discount, so
 *
 *   · three identical adjacent same-form items ≈ 1 + 0.5 + 0.25 = 1.75, NOT 3;
 *   · three items of different forms keep full weight = 3;
 *   · three same-form items scattered apart (gap > 1) keep 3 as well, because a
 *     gap restarts the run.
 */
const effectiveMass = (observations: readonly Observation[], decay: number): number =>
	runIndices(observations).reduce((mass, run) => mass + runDiscount(run, decay), 0);

export { effectiveMass };
