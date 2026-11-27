// ── PERCENT ─────────────────────────────────────────────────────────────────
//
// A number in [0, 1] written the way a person reads it. The rule is optional and
// purely cosmetic: `cap` is the highest percent that may be printed, and
// `decimalsFrom` says from which percent on one decimal is kept.
//
// The folder stands alone: the clamp is spelled out here instead of reaching
// into `../math/`.

/** How to print a percent; both fields are optional. */
export interface PercentRule {
	/** Highest percent that may be printed. Without it the value is not capped. */
	readonly cap?: number;
	/** From this percent on, print one decimal instead of a whole number. */
	readonly decimalsFrom?: number;
}

/**
 * A number in [0, 1] as a percent string: `0.5` → `"50"`, `0.125` → `"13"`.
 *
 * With a rule: `percent(1, { cap: 99.9, decimalsFrom: 99 })` → `"99.9"`, so a
 * value that is certainly true can still be printed as "almost".
 * A non-finite value counts as 0.
 */
const percent = (value: number, rule: PercentRule = {}): string => {
	const safe = Number.isFinite(value) ? value : 0;
	const shown = Math.min(Math.max(0, Math.min(1, safe)) * 100, rule.cap ?? Number.POSITIVE_INFINITY);

	if (rule.decimalsFrom !== undefined && shown >= rule.decimalsFrom) {
		return (Math.floor(shown * 10) / 10).toFixed(1);
	}

	return String(Math.round(shown));
};

export { percent };
