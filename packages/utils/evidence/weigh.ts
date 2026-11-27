// ── WEIGH ONE GROUP ─────────────────────────────────────────────────────────
//
// One group's value against everything the group stands for: a group that is
// half of the whole can only say so much. Domain-blind.

/** One value forced into [0, 1]. */
const clamped = (value: number): number => Math.max(0, Math.min(1, value));

/** One group's value, weighed by how much that group stands for overall. */
const weigh = (value: number, weight: number, groups: number): number =>
	weight > 0 ? 1 - Math.pow(1 - clamped(value), weight * groups) : 0;

export { weigh };
