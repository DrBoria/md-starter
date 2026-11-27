/**
 * ── ONE LANE, ONE SLOT (BOUNDED PACKING) ──────────────────────────────────
 *
 * A corridor is a vertical strip between two columns, and every lane crossing
 * it needs its own height. Two plateaus in the same slot overlap and their
 * captions land on one line, so a corridor's lanes are PACKED into slots:
 *   1. every lane states its NATURAL band: a centre (its ends' midpoint, or a
 *      gap lane's gap Y), its end span and a thickness (label 16, red 6, gap 4);
 *   2. the band `[lo, hi]` is an INVARIANT of the output: EVERY returned slot
 *      satisfies `lo <= slot.top` and `slot.bottom <= hi` BY CONSTRUCTION, not
 *      by iteration luck. Lanes are placed in hug/centre order from their
 *      natural centres, then contained: a whole-stack shift up when the tail
 *      spills past `hi`, else a contiguous from-`lo` fallback;
 *   3. a caption is a VIEW of a lane that needs a 14px glyph band: only the
 *      first `k` labeled lanes (highest in hug order) fit one. Every other lane
 *      degrades to a THIN unlabeled ribbon (FLOOR 3, gap may close, never below
 *      0) — the same unlabeled-ribbon mechanism as elsewhere. Only the thin
 *      lanes shrink; readable slots never do. Nothing is displaced off-board;
 *   4. `shift = slotCentre - naturalCentre` records a lane's factual
 *      displacement for consumers, while the GEOMETRY is driven by the
 *      ABSOLUTE slot centre: every unit of one block is measured with
 *      `plateau = slotCentre`, so the block is ONE flat band (never a fan);
 *   5. blocks of one wall divide that wall's vertical extent into equal bands
 *      in block order (top of the topmost unit first), so coinciding blocks
 *      never fight for one slot.
 */
export type { BoardBounds, Positioned } from "./position/slots.js";
export { positionRibbons } from "./position/ribbons.js";
