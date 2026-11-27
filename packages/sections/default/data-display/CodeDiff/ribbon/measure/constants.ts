import { RIBBON } from "@md-code/sections/default/data-display/CodeDiff/constants.js";
const round = (v: number): number => Math.round(v * 10) / 10;
/** Band thicknesses by lane kind (see `RIBBON` for why each value). Exported so
 *  the slot packer's headroom uses the SAME label band budget. */
export const LABEL_THICKNESS = RIBBON.LabelThickness;
/** The minimum slot height that can hold a readable caption: the 14px glyph
 *  box. A lane whose allocated slot is thinner has NO room for text and
 *  degrades to an UNLABELED thin ribbon (its label survives as a <title>
 *  tooltip on the path group) — the SAME mechanism as an AST unlabeled ribbon.
 *  Shares the packer's labeled floor (both 14px). */
export const CAPTION_MIN = RIBBON.LabeledFloor;
const RED_THICKNESS = RIBBON.RedThickness;
const GAP_THICKNESS = RIBBON.GapThickness;
const ADJACENT = RIBBON.Adjacent;
/** Half-thickness of a gap end: the thin inter-line tip BETWEEN rows. */
const GAP_HALF = RIBBON.GapHalf;
/** Approximate monospace advance used to fit a caption to the corridor. */
const CHAR_W = RIBBON.CharWidth;
/** Caption glyph ascent inside its own slot (see `RIBBON.CaptionBaseline`). */
const CAPTION_ASCENT = RIBBON.CaptionBaseline;
/** Caption glyph descent (see `RIBBON.CaptionDescent`). */
const CAPTION_DESCENT = RIBBON.CaptionDescent;
/** The band thickness of one lane, before any slot packing shrinks it. */
const thicknessOf = (label: string | null, gapEnded: boolean, rowHeight: number): number => {
	// A LABELED gap lane still carries a caption: its slot must fit the glyph
	// box exactly like any labeled lane (green = same mechanics as red). Only
	// an UNLABELED gap lane is the thin hairline.
	if (gapEnded && label === null) return GAP_THICKNESS;
	return Math.min(label === null ? RED_THICKNESS : LABEL_THICKNESS, rowHeight);
};
export { round, ADJACENT, GAP_HALF, CHAR_W, CAPTION_ASCENT, CAPTION_DESCENT, thicknessOf };
