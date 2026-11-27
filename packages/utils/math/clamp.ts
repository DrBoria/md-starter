// ── CLAMP ───────────────────────────────────────────────────────────────────
//
// One number forced into [0, 1]. Every helper in this folder is built on it, so
// a caller passing a value from outside the range never has to guard it itself.

/** Clamp a number into [0, 1]. */
const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));

export { clamp01 };
