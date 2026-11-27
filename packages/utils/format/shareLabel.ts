// ── SHARE LABEL ─────────────────────────────────────────────────────────────
//
// The caption of one item next to the share it covers: the word alone when the
// share is whole, `word · 40%` when it is not. The number is written by the
// caller's `asPercent`, so the same label can print a different precision.
//
// The folder stands alone: the clamp is spelled out here.

/** One item with the share it covers: `word`, or `word · 40%`. */
const shareLabel = (word: string, share: number, asPercent: (share: number) => string): string => {
	const clamped = Math.max(0, Math.min(1, share));

	return clamped >= 1 ? word : `${word} · ${asPercent(clamped)}%`;
};

export { shareLabel };
