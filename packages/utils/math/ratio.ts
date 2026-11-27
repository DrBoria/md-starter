// ── RATIO ───────────────────────────────────────────────────────────────────
//
// The share of a total that a matched part covers, kept inside [0, 1]. An empty
// total has no share at all and answers 0 instead of `NaN`.
//
// Stands alone: the clamp is spelled out here rather than imported from
// `./clamp.js`.

/** `matched / total` clamped into [0, 1]; 0 when there is nothing to compare. */
const ratio = (matched: number, total: number): number => (total > 0 ? Math.max(0, Math.min(1, matched / total)) : 0);

export { ratio };
