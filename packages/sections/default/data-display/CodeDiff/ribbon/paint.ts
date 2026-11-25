import type { MeasuredRibbon } from "./types.js";
import type { Positioned } from "./hooks/position.js";
import { paintKey, paintedHot } from "./plateau.js";
import type { BlockGroup, PaintGroup } from "./plateau.js";
import type { PlateauBox } from "./waist.js";

/**
 * The backdrop PAINTERS: ONE compositing group per COLOUR — every body and
 * sleeve of the blocks painting that colour — and, inside it, ONE membership
 * group per block (`data-block`, the level hover resolves).
 *
 * THE LAW OF ONE ALPHA: a fill's alpha moves ONTO its colour group (`opacity`)
 * and the shapes inside carry the bare colour — they merge, never stack. Two
 * blocks of one colour share the group, so crossing sleeves keep the colour of
 * ONE ribbon; a hot block takes another alpha and gets its own group.
 */

export const SVG_NS = "http://www.w3.org/2000/svg";

/** One `<path>` painted in an already decided colour, never stroked. */
export const pathOf = (d: string, fill: string): SVGPathElement => {
	const path = document.createElementNS(SVG_NS, "path");
	path.setAttribute("d", d);
	path.setAttribute("fill", fill);
	path.setAttribute("stroke", "none");
	return path;
};

export interface RibbonGroupArgs {
	readonly shape: MeasuredRibbon;
	/** The paint group's ONE opaque colour, shared by the body and every sleeve. */
	readonly fill: string;
	readonly hot: boolean;
}

/** One ribbon's group: its SLEEVES (its full path when it has no plateau), in
 *  the paint group's opaque colour — the alpha lives one level up. A ribbon
 *  whose caption was dropped still names itself via a `<title>`. */
export const ribbonGroup = ({ shape, fill, hot }: RibbonGroupArgs): SVGGElement => {
	const group = document.createElementNS(SVG_NS, "g");
	group.setAttribute("data-ribbon", shape.id);
	group.setAttribute("data-hot", hot ? "true" : "false");
	for (const connector of shape.connectors) group.append(pathOf(shape.sleeves ?? connector.path, fill));
	if (shape.caption === null && shape.label !== null) {
		const title = document.createElementNS(SVG_NS, "title");
		title.textContent = shape.label;
		group.append(title);
	}
	return group;
};

/** A closed rectangle: the shared body and a hot unit's lane share ONE shape. */
const rectPath = (box: PlateauBox): string => `M ${box.x1} ${box.top} L ${box.x2} ${box.top} L ${box.x2} ${box.bottom} L ${box.x1} ${box.bottom} Z`;

/** The block's ONE flat body; `data-ribbon-members` resolves a hover on it. */
const plateauBody = (plateau: PlateauBox, members: readonly string[], fill: string): SVGPathElement => {
	const body = pathOf(rectPath(plateau), fill);
	body.setAttribute("data-block-plateau", "true");
	body.setAttribute("data-ribbon-members", members.join(" "));
	// The backdrop SVG is pointer-transparent; the block body re-enables hits.
	body.setAttribute("pointer-events", "auto");
	return body;
};

/** THE HOT UNIT'S LANE: ONE row of code, centred in the body it crosses and
 *  clipped to it, so the unit never breaks at a plane it does not own. */
const laneOf = (plateau: PlateauBox, rowHeight: number): PlateauBox => {
	const midY = (plateau.top + plateau.bottom) / 2;
	const top = Math.max(plateau.top, midY - rowHeight / 2);
	const bottom = Math.min(plateau.bottom, midY + rowHeight / 2);
	return { x1: plateau.x1, x2: plateau.x2, top, bottom };
};

/** The hot unit's lane path. It lies OVER the standing body, so it must not
 *  steal that body's own hover. */
const unitLane = (lane: PlateauBox, fill: string): SVGPathElement => {
	const path = pathOf(rectPath(lane), fill);
	path.setAttribute("data-unit-lane", "true");
	path.setAttribute("pointer-events", "none");
	return path;
};

export interface BlockGroupArgs {
	readonly block: BlockGroup;
	/** The units THIS node paints (the hot unit is split into its own node). */
	readonly units: readonly Positioned[];
	/** The paint group's ONE opaque colour, shared by the body and its units. */
	readonly color: string;
	readonly hotRibbon: string | null;
	readonly hotBlock: string | null;
	/** ONE row of code: the height of a hot unit's lane through a body. */
	readonly rowHeight: number;
}

/** ONE block = ONE membership group (`data-block`): its body and every unit it
 *  paints carry the paint group's bare colour — the alpha lives one level up.
 *  THE LAW: a block hover burns EVERY member and its body; a unit hover burns
 *  that ONE unit — its lane through the body first, then its sleeves. */
export const blockGroup = ({ block, units, color, hotRibbon, hotBlock, rowHeight }: BlockGroupArgs): SVGGElement | null => {
	if (units.length === 0) return null;
	const hot = paintedHot(block, hotRibbon, hotBlock);
	const group = document.createElementNS(SVG_NS, "g");
	group.setAttribute("data-block", block.members.join(" "));
	// `data-block-hot` states the BLOCK fact: a split unit burns alone, so its
	// node paints hot while the block itself stays standing.
	group.setAttribute("data-block-hot", hot && block.unitHot !== true ? "true" : "false");
	if (block.unitHot === true) group.setAttribute("data-unit-hot", "true");
	if (block.plateau !== null) {
		group.append(block.unitHot === true ? unitLane(laneOf(block.plateau, rowHeight), color) : plateauBody(block.plateau, block.members, color));
	}
	for (const unit of units) group.append(ribbonGroup({ shape: unit.shape, fill: color, hot }));
	return group;
};

export interface PaintGroupArgs {
	readonly group: PaintGroup;
	/** The scene's units by member id, in member order. */
	readonly unitsOf: (members: readonly string[]) => readonly Positioned[];
	readonly hotRibbon: string | null;
	readonly hotBlock: string | null;
	readonly rowHeight: number;
}

/** ONE colour = ONE compositing group: `opacity` is that fill's alpha, so every
 *  body and sleeve of the colour merges into one silhouette. `data-block` keeps
 *  the per-block membership level for hover; `data-paint` names the group. */
export const paintGroup = ({ group, unitsOf, hotRibbon, hotBlock, rowHeight }: PaintGroupArgs): SVGGElement => {
	const node = document.createElementNS(SVG_NS, "g");
	node.setAttribute("data-paint", paintKey(group.color, group.alpha));
	if (group.alpha !== 1) node.setAttribute("opacity", String(group.alpha));
	for (const block of group.blocks) {
		const child = blockGroup({ block, units: unitsOf(block.painted ?? block.members), color: group.color, hotRibbon, hotBlock, rowHeight });
		if (child !== null) node.append(child);
	}
	return node;
};
