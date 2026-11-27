// ── COMBINE ─────────────────────────────────────────────────────────────────
//
// Independent values add up: two pieces that each say "this is true with 0.4"
// together say "with 0.64", never more than 1. Domain-blind.
//
// The folder stands alone: the clamp is spelled out here instead of reaching
// into `../math/`.

/** One value forced into [0, 1]. */
const clamped = (value: number): number => Math.max(0, Math.min(1, value));

/** Independent values add up: `1 - Π(1 - value)`, clamped into [0, 1]. */
const combine = (values: readonly number[]): number =>
	clamped(1 - values.reduce((rest, value) => rest * (1 - clamped(value)), 1));

export { combine };
