import type { Box } from "@md-code/sections/default/data-display/CodeDiff/rows/types.js";
import type { RibbonCaption } from "@md-code/sections/default/data-display/CodeDiff/ribbon/types.js";
import { waistOf } from "@md-code/sections/default/data-display/CodeDiff/ribbon/waist.js";
import { round, CHAR_W, CAPTION_ASCENT, CAPTION_DESCENT } from "./constants.js";
import { waistInputOf } from "./boxes.js";
import type { MeasuredEnd, PairContext } from "./boxes.js";
/** Fit a label to the corridor: truncate with "…" and keep the full text as
 *  the caption title (the renderer turns it into a <title> tooltip). */
const fitCaption = (label: string, width: number): { text: string; title?: string } => {
	const max = Math.max(1, Math.floor(width / CHAR_W));
	if (label.length <= max) return { text: label };
	return { text: `${label.slice(0, Math.max(1, max - 1))}…`, title: label };
};

/** The caption + corridor box of the first two ends (where the label lives).
 *  The caption NEVER exceeds the corridor: it is clamped to ax..bx — a label
 *  wider than the corridor is truncated, never spilled over code. */
const captionOf = (
	ends: readonly MeasuredEnd[],
	ctx: PairContext,
	label: string | null,
): { caption: RibbonCaption | null; box: Box | null } => {
	const first = ends[0];
	const second = ends[1];
	if (first?.box == null || second?.box == null) return { caption: null, box: null };
	const input = waistInputOf(first, second, ctx);
	if (input === null) return { caption: null, box: null };
	const width = Math.max(0, round(input.bx - input.ax));
	// A RED (or any labeled) lane is ALWAYS captioned: the packer grows the band
	// to give every labeled lane a readable 14px slot, so a caption never has to
	// be dropped. Only a label that is null BY DATA (an AST tree row, a one-sided
	// stub with no caption) stays unlabeled — that is the data's choice, not a
	// degradation. The glyph band may overflow the visible rows because the board
	// grows to the corridor's painted extent (see the position hook).
	const readable = label !== null;
	const fitted: { text: string; title?: string } = readable ? fitCaption(label, width) : { text: "" };
	const make = (x: number, y: number): RibbonCaption => ({
		x,
		y,
		maxWidth: width,
		text: fitted.text,
		...(fitted.title === undefined ? {} : { title: fitted.title }),
	});
	/** The baseline that vertically centres the caption in `box`: the glyph box's
	 *  centre is the slot centre, and the baseline sits `(ascent − descent) / 2`
	 *  below it. For a 16px slot that is the old top+11 baseline; for a TALL shared
	 *  plateau it keeps the text in the middle, not at the top edge. */
	const centredY = (box: Box): number => round((box.top + box.bottom) / 2 + (CAPTION_ASCENT - CAPTION_DESCENT) / 2);
	if (ends.length === 2) {
		const waist = waistOf(input);
		// CENTRED IN THE SLOT: the caption's glyph box is centred on the band's
		// midline, so a TALL shared plateau (a bundle spanning several rows) reads
		// from its middle, not from its top edge. The band is the waist's own band;
		// its centre is `waist.nodeY`.
		const top = round(waist.nodeY - waist.half);
		const box = { top, bottom: round(waist.nodeY + waist.half), left: round(input.ax), right: round(input.bx) };
		return { caption: readable ? make(waist.midX, centredY(box)) : null, box };
	}
	const box = {
		top: Math.min(first.box.top, second.box.top),
		bottom: Math.max(first.box.bottom, second.box.bottom),
		left: round(input.ax),
		right: round(input.bx),
	};
	return { caption: readable ? make(round((input.ax + input.bx) / 2), centredY(box)) : null, box };
};
export { captionOf };
