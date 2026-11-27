import type { Ribbon, RibbonConnector } from "@md-code/sections/default/data-display/CodeDiff/ribbon/types.js";
import type { AnchorLookup } from "@md-code/sections/default/data-display/CodeDiff/surface/types.js";
import { waistOf, waistPath } from "@md-code/sections/default/data-display/CodeDiff/ribbon/waist.js";
import type { Waist, WaistInput } from "@md-code/sections/default/data-display/CodeDiff/ribbon/waist.js";
import { round } from "./constants.js";
import { connectorPath, waistInputOf } from "./boxes.js";
import type { MeasuredEnd, PairContext, RibbonColumnBox } from "./boxes.js";
/** The waist of a pair of ends: the shared input and the band it produces.
 *  One computation per pair, so the connector path, the plateau and the
 *  sleeves can never disagree about where the flat middle is. */
const pairOf = (
	left: MeasuredEnd,
	right: MeasuredEnd,
	ctx: PairContext,
): { input: WaistInput; waist: Waist } | null => {
	const input = waistInputOf(left, right, ctx);
	return input === null ? null : { input, waist: waistOf(input) };
};

/** One connector between neighbouring ends: ONE unbroken strip covering both
 *  rows and the corridor between them (waist for a pair, straight strip for N). */
const connectorOf = (
	left: MeasuredEnd,
	right: MeasuredEnd,
	ctx: PairContext,
	twoEnds: boolean,
): RibbonConnector | null => {
	const pair = pairOf(left, right, ctx);
	if (pair === null || left.box === null || right.box === null) return null;
	const { input } = pair;
	if (twoEnds) {
		const { waist } = pair;
		return {
			from: left.column,
			to: right.column,
			path: waistPath(input, waist),
			height: round(waist.half * 2),
			cx: waist.midX,
			cy: waist.nodeY,
		};
	}
	const { ax, bx } = input;
	const al = input.al ?? ax;
	const br = input.br ?? bx;
	const height = Math.max(left.box.bottom - left.box.top, right.box.bottom - right.box.top);
	return {
		from: left.column,
		to: right.column,
		path: connectorPath(left.box, right.box, { ax, bx, al, br }),
		height: round(height),
		cx: round((ax + bx) / 2),
		cy: round((Math.max(left.box.top, right.box.top) + Math.min(left.box.bottom, right.box.bottom)) / 2),
	};
};

/** Every connector of a measured ribbon, neighbouring end to neighbouring end. */
const connectorsOf = (ends: readonly MeasuredEnd[], ctx: PairContext): RibbonConnector[] => {
	const out: RibbonConnector[] = [];
	for (let i = 0; i < ends.length - 1; i += 1) {
		const left = ends[i];
		const right = ends[i + 1];
		if (left === undefined || right === undefined) continue;
		const connector = connectorOf(left, right, ctx, ends.length === 2);
		if (connector !== null) out.push(connector);
	}
	return out;
};

export interface MeasureArgs {
	readonly ribbon: Ribbon;
	readonly columns: readonly RibbonColumnBox[];
	readonly lookup: AnchorLookup;
	readonly rowHeight: number;
	/** Moves the two-column waist to its allocated slot; ends stay put. */
	readonly shift?: number;
	/** THE LAW OF ONE FLAT PLATEAU: an ABSOLUTE screen Y for the flat middle.
	 *  It wins over `shift` (which stays for ungrouped units and old callers),
	 *  so every unit of one block gets the SAME `nodeY` and `half` — one band. */
	readonly plateau?: number;
	/** The allocated band thickness when the slot packer shrank it; the
	 *  natural thickness (label / red / gap) when omitted. */
	readonly thickness?: number;
	/** The row ids OTHER ribbons place on each column (the blocks a lone end
	 *  hugs). A one-ended ribbon's synthetic gap end aims at the gap above the
	 *  opposite block's first row / below its last row — never into mid-air. */
	readonly placed?: ReadonlyMap<string, readonly string[]>;
}
export { pairOf, connectorsOf };
