// ── FIXED ───────────────────────────────────────────────────────────────────
//
// A number printed with a fixed number of decimals — a score, a ratio, any
// measured value. A value that is not a number has no digits to print, so a
// placeholder stands in its place.

/**
 * `value` with `digits` decimals: `fixed(0.8765)` → `"0.88"`.
 * A non-finite value prints `missing` instead.
 */
const fixed = (value: number, digits = 2, missing = "—"): string =>
	Number.isFinite(value) ? value.toFixed(digits) : missing;

export { fixed };
