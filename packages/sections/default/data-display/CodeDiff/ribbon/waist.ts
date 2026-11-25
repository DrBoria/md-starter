import type { Box } from "@md-code/sections/default/data-display/CodeDiff/rows/types.js";
import { RIBBON } from "@md-code/sections/default/data-display/CodeDiff/constants.js";

/**
 * ── THE WAIST ──────────────────────────────────────────────────────────────
 *
 * A two-column connector leaves the FULL height of one end, climbs to a flat
 * plateau (where the caption sits), runs straight, then descends to the full
 * height of the other end. The plateau spans the MIDDLE 60% of the corridor and
 * the cubic approach runs live ONLY in the 20% edge zones next to each column —
 * so a crowded corridor is a stack of disjoint horizontal bands, not a pile of
 * diagonals. `shift` moves the plateau to its allocated slot while BOTH ENDS
 * stay on their boxes — a gap end's tip stays at its gap Y, always.
 */

const round = (v: number): number => Math.round(v * 10) / 10;

/** The plateau covers the middle 60% of the corridor (half = 30%). */
const PLATEAU_HALF = RIBBON.PlateauHalf;

export interface Waist {
	readonly midX: number;
	readonly nodeY: number;
	readonly half: number;
	readonly plateau: number;
}

/** Everything the waist needs: the two end boxes, their corridor edges, the
 *  outer column edges (the ribbon covers its rows to those edges), the band
 *  thickness, and the slot shift. */
export interface WaistInput {
	readonly a: Box;
	readonly b: Box;
	readonly ax: number;
	readonly bx: number;
	/** Outer edge of the left column (ribbon start). Defaults to ax. */
	readonly al?: number;
	/** Outer edge of the right column (ribbon end). Defaults to bx. */
	readonly br?: number;
	/** The band thickness (half of it is the plateau half-height). */
	readonly thickness: number;
	readonly shift?: number;
	/** The lane's plateau centre when it is NOT the ends' midpoint (a gap
	 *  lane's centre is its gap Y). The packer shifts relative to THIS. */
	readonly center?: number;
	/** THE LAW OF ONE FLAT PLATEAU: an ABSOLUTE screen Y for the flat middle.
	 *  When set it wins over `shift`, so every unit of one block is measured at
	 *  the SAME centre and `round()` can never fan the block apart. */
	readonly plateau?: number;
}

const centreY = (box: Box): number => (box.top + box.bottom) / 2;

/** Where the flat middle sits and how tall it is. The natural centre is the
 *  midpoint of the two ends (or the lane's own `center`); `shift` moves it to
 *  its allocated slot, while an absolute `plateau` REPLACES both — that is how
 *  every unit of one block lands on exactly one flat band. */
export const waistOf = ({ a, b, ax, bx, thickness, shift = 0, center, plateau }: WaistInput): Waist => {
	const midX = round((ax + bx) / 2);
	const half = round(thickness / 2);
	// `plateau` is already an absolute screen coordinate: it needs no arithmetic
	// against a natural centre, so all units of one block share ONE `nodeY`.
	const nodeY = plateau !== undefined ? round(plateau) : round((center ?? (centreY(a) + centreY(b)) / 2) + shift);
	const plateauHalf = round(Math.abs(bx - ax) * PLATEAU_HALF);
	return { midX, nodeY, half, plateau: plateauHalf };
};

/** THE RIBBON: one closed path. It starts at the LEFT edge of the left row,
 *  covers that row, waists through the corridor, covers the right row to its
 *  RIGHT edge, and returns — a single unbroken strip. The row coverage is the
 *  ribbon's own body, not a separate band. `al`/`br` are the outer column edges. */
export const waistPath = ({ a, b, ax, bx, al, br }: WaistInput, waist: Waist): string => {
	const { midX, nodeY, half, plateau } = waist;
	const pL = round(midX - plateau);
	const pR = round(midX + plateau);
	const runL = (pL - ax) * RIBBON.RunFraction;
	const runR = (bx - pR) * RIBBON.RunFraction;
	const nTop = round(nodeY - half);
	const nBot = round(nodeY + half);
	const leftEdge = round(al ?? ax);
	const rightEdge = round(br ?? bx);
	return [
		// left row: outer edge → corridor edge (the ribbon covers its row)
		`M ${leftEdge} ${round(a.top)}`,
		`L ${round(ax)} ${round(a.top)}`,
		`C ${round(ax + runL)} ${round(a.top)} ${round(pL - runL)} ${nTop} ${pL} ${nTop}`,
		`L ${pR} ${nTop}`,
		`C ${round(pR + runR)} ${nTop} ${round(bx - runR)} ${round(b.top)} ${round(bx)} ${round(b.top)}`,
		// right row: corridor edge → outer edge
		`L ${rightEdge} ${round(b.top)}`,
		`L ${rightEdge} ${round(b.bottom)}`,
		`L ${round(bx)} ${round(b.bottom)}`,
		`C ${round(bx - runR)} ${round(b.bottom)} ${round(pR + runR)} ${nBot} ${pR} ${nBot}`,
		`L ${pL} ${nBot}`,
		`C ${round(pL - runL)} ${nBot} ${round(ax + runL)} ${round(a.bottom)} ${round(ax)} ${round(a.bottom)}`,
		`L ${leftEdge} ${round(a.bottom)}`,
		"Z",
	].join(" ");
};
