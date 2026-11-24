// ── DISPLAY-ONLY: HOW MUCH OF A PIECE CORRESPONDS ──────────────────────────
//
// A share is a CAPTION, not a coefficient. It says `word · 60%` for the reader —
// five corresponding against thirteen — and it NEVER feeds a score.
// Single-count means the unmatched five are already contra observations;
// scaling the six corresponding ones by 0.6 on top of that counted the same
// five facts twice.
//
// Kept for report wording only:
//   · 1.00 — the piece corresponds exactly; it prints no number (a 100% label on
//            every row is noise);
//   · 0.5…1 — it corresponds partly; the row states %;
//   · below 0.5 — it hardly corresponds; the row is not drawn (see
//            `MIN_CORRESPONDENCE`, read by the report's row builders).

import { clamp01 } from "./accumulate.js";

/**
 * A percent that can APPROACH 100 but never say it: evidence is asymptotic, so
 * `0.99999` prints `99.9` and even a perfect 1 prints `99.9`, never `100`.
 */
const percentOf = (value: number): string => {
	const pct = Math.min(clamp01(value) * 100, 99.9);
	if (pct >= 99) return (Math.floor(pct * 10) / 10).toFixed(1);

	return String(Math.round(pct));
};

/** How much of a piece corresponded, in [0, 1]. */
const correspondence = (matched: number, total: number): number => (total > 0 ? clamp01(matched / total) : 0);

/** Below this share a piece is not a correspondence worth DRAWING (report only). */
const MIN_CORRESPONDENCE = 0.5;

/** The caption a piece prints: its name alone at 100%, `name · NN%` when it differs. */
const pieceWord = (word: string, matched: number, total: number): string => {
	const share = correspondence(matched, total);

	return share >= 1 ? word : `${word} · ${percentOf(share)}%`;
};

export { percentOf, correspondence, MIN_CORRESPONDENCE, pieceWord };
