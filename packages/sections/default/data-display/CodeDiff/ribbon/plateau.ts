import type { Positioned } from "@md-code/sections/default/data-display/CodeDiff/ribbon/hooks/position.js";
import type { AlphaSplit, ToneApi } from "@md-code/sections/default/data-display/CodeDiff/ribbon/hooks/tone.js";
import { splitAlpha } from "@md-code/sections/default/data-display/CodeDiff/ribbon/hooks/tone.js";
import type { PlateauBox } from "@md-code/sections/default/data-display/CodeDiff/ribbon/waist.js";

/**
 * ── ONE BLOCK, ONE MEMBERSHIP. ONE COLOUR, ONE COMPOSITING GROUP ───────────
 *
 * A block is visual sugar: several units of one corridor that share a slot
 * band, a flat plateau and a tone. THE LAW: shapes of ONE `(color, alpha)` are
 * painted in ONE group with ONE alpha — the bodies and every member's sleeves
 * of all blocks of that colour, so the shapes merge into a single silhouette
 * and the alpha is applied once. A point where two ribbons cross keeps the
 * colour of ONE ribbon: no translucent fill ever stacks. Membership stays a
 * per-block fact (`data-block`) for hover; opacity is a per-colour fact.
 *
 * Membership is decided by the FACTUAL geometry of each unit (its measured
 * `PlateauBox` plus its allocated slot band), never by a key that could differ
 * from what is painted. Two units that merely share a slot by accident but
 * whose plateaus differ stay separate.
 *
 * A unit with no plateau (an N-end connector: 3+ columns, or a zero-size band)
 * paints its FULL path, so it owns no body to share; such units group by slot
 * band and tone alone — their full paths still compose at ONE alpha.
 */

/** The slot band and plateau tolerances when deciding "same block". */
const SAME = 1e-6;

/** Joins a paint group's colour and alpha into its identity key. */
const PAINT_KEY_SEPARATOR = "@";

/** One painted block: its body (null when the block has none), its tone and
 *  every member id. A node may paint only SOME members (`painted`): the ONE hot
 *  unit of a standing block is split out so it can take the hot alpha alone. */
export interface BlockGroup {
	readonly tone: string;
	readonly hot: boolean;
	/** The flat body THIS node paints; null for a full-path (N-end) block and for
	 *  a node whose body belongs to ANOTHER node (the split hot unit's). */
	readonly plateau: PlateauBox | null;
	readonly members: readonly string[];
	/** The members whose sleeves THIS node paints; absent = every member. */
	readonly painted?: readonly string[];
	/** This node is the hot unit split out of a standing block. */
	readonly unitHot?: boolean;
}

/** The BODY of a block, flattened: its rectangle, its tone and its members. */
export interface BlockPlateau {
	readonly x1: number;
	readonly x2: number;
	readonly top: number;
	readonly bottom: number;
	readonly tone: string;
	readonly hot: boolean;
	readonly members: readonly string[];
}

/** What the block scan needs from the scene: the chain under the pointer and
 *  the block whose BODY/CAPTION is under it (`hotBlock` names its first member). */
export interface BlockPlateauContext {
	readonly hotRibbon: string | null;
	readonly hotBlock: string | null;
}

interface Accumulator {
	readonly slotTop: number;
	readonly slotBottom: number;
	readonly plateau: PlateauBox | null;
	readonly tone: string;
	readonly members: string[];
}

const same = (a: number, b: number): boolean => Math.abs(a - b) <= SAME;

const samePlateau = (a: PlateauBox | null, b: PlateauBox | null): boolean =>
	a === null || b === null
		? a === b
		: same(a.x1, b.x1) && same(a.x2, b.x2) && same(a.top, b.top) && same(a.bottom, b.bottom);

/** The accumulator a unit belongs to, creating one when no block matches yet. */
const blockOf = (
	units: readonly Accumulator[],
	slotTop: number,
	slotBottom: number,
	plateau: PlateauBox | null,
	tone: string,
): Accumulator | null => {
	for (const unit of units) {
		if (
			same(unit.slotTop, slotTop) &&
			same(unit.slotBottom, slotBottom) &&
			unit.tone === tone &&
			samePlateau(unit.plateau, plateau)
		)
			return unit;
	}
	return null;
};

/** The one hotness rule: a hover burns a block only from its BODY/CAPTION. */
export const blockIsHot = (members: readonly string[], hotBlock: string | null): boolean =>
	hotBlock !== null && members.includes(hotBlock);

/** Every painted block in the scene, in first-member order. */
export const blockGroups = (measured: readonly Positioned[], ctx: BlockPlateauContext): BlockGroup[] => {
	const blocks: Accumulator[] = [];
	for (const { ribbon, shape, slot } of measured) {
		const found = blockOf(blocks, slot.top, slot.bottom, shape.plateau, shape.tone);
		if (found !== null) {
			found.members.push(ribbon.id);
			continue;
		}
		blocks.push({
			slotTop: slot.top,
			slotBottom: slot.bottom,
			plateau: shape.plateau,
			tone: shape.tone,
			members: [ribbon.id],
		});
	}
	return blocks.map((block) => ({
		tone: block.tone,
		hot: blockIsHot(block.members, ctx.hotBlock),
		plateau: block.plateau,
		members: block.members,
	}));
};

/** Every block BODY in the scene, in first-member order. A full-path block has
 *  no flat band to paint, so it contributes no body. */
export const blockPlateaus = (measured: readonly Positioned[], ctx: BlockPlateauContext): BlockPlateau[] => {
	const out: BlockPlateau[] = [];
	for (const block of blockGroups(measured, ctx)) {
		if (block.plateau === null) continue;
		out.push({
			x1: block.plateau.x1,
			x2: block.plateau.x2,
			top: block.plateau.top,
			bottom: block.plateau.bottom,
			tone: block.tone,
			hot: block.hot,
			members: block.members,
		});
	}
	return out;
};

/** ── THE HOT CHAIN BURNS WHOLE ─────────────────────────────────────────────
 *  Alpha is a per-COLOUR fact, so the hot unit of a standing block splits into
 *  its OWN node (hot channel) while the rest of its block stays standing. A
 *  block of ONE unit IS that unit: it burns whole.
 *
 *  THE WHOLE CONNECTION, not a piece of it: the split node takes the body TOO
 *  (the flat band every member of a block shares is the waist/plateau the unit
 *  runs through), so the hovered row burns its own row on BOTH sides, its
 *  connectors, its waist and its plateau — one unbroken chain in ONE tone. The
 *  standing node then paints no body at all: a body is painted ONCE, and it is
 *  the hot node's. (A one-row `lane` through the standing body was a stub: it
 *  lit one row of a band the unit owns entirely.) */
export const paintedBlocks = (blocks: readonly BlockGroup[], ctx: BlockPlateauContext): BlockGroup[] => {
	const out: BlockGroup[] = [];
	for (const block of blocks) {
		const hotUnit = ctx.hotRibbon !== null && block.members.includes(ctx.hotRibbon) ? ctx.hotRibbon : null;
		if (hotUnit === null || block.hot || block.members.length === 1) {
			out.push(block);
			continue;
		}
		out.push({ ...block, painted: block.members.filter((id) => id !== hotUnit), plateau: null });
		out.push({ ...block, hot: false, members: [hotUnit], painted: [hotUnit], unitHot: true });
	}
	return out;
};

/** A block hover burns every member; a unit hover burns that ONE unit. */
export const paintedHot = (block: BlockGroup, hotRibbon: string | null, hotBlock: string | null): boolean =>
	block.unitHot === true ||
	blockIsHot(block.members, hotBlock) ||
	(block.members.length === 1 && block.members[0] === hotRibbon);

/**
 * ── ONE COLOUR, ONE COMPOSITING GROUP ──────────────────────────────────────
 *
 * THE LAW IS ABOUT THE COLOUR, NOT THE BLOCK: opacity is applied to a GROUP of
 * shapes, so every shape of one `(color, alpha)` must live in ONE such group —
 * two blocks that happen to paint the same colour, their sleeves, their bodies
 * and full N-end paths alike. Inside that group shapes merge into a single
 * silhouette, so a crossing keeps the colour of ONE ribbon: alpha never stacks.
 *
 * Blocks of DIFFERENT colours stay in different groups: one hue over another
 * tells about two different facts, and that layering IS the information.
 * A hot block takes the hot alpha, so it always lands in its own group — a hot
 * chain must be distinguishable from the standing blocks of its own colour.
 */

/** One compositing group: every node painted in this ONE colour at this ONE
 *  alpha, in first-member order. */
export interface PaintGroup {
	readonly color: string;
	readonly alpha: number;
	/** Some node of the group paints a HOT chain (the hover channel). */
	readonly hot: boolean;
	readonly blocks: readonly BlockGroup[];
}

/** What the paint pass needs from the scene. */
export interface PaintContext {
	/** The ONE tone source: the colour of a block's key comes from the theme. */
	readonly tone: ToneApi;
	/** The chain under the pointer: it decides which ONE unit splits out. */
	readonly hotRibbon: string | null;
	/** The block whose body/caption is under the pointer: it burns whole. */
	readonly hotBlock: string | null;
}

/** The key two blocks must share to compose together: colour AND alpha. */
export const paintKey = (color: string, alpha: number): string => `${color}${PAINT_KEY_SEPARATOR}${alpha}`;

/** The colour a block paints with, alpha split off: its tone key resolved by
 *  the ONE tone source, the standing or the hot channel. */
const paintOf = (block: BlockGroup, ctx: PaintContext): AlphaSplit => {
	const channels = ctx.tone.colorOfKey(block.tone);
	return splitAlpha(paintedHot(block, ctx.hotRibbon, ctx.hotBlock) ? channels.hot : channels.fill);
};

/** Blocks folded by their `(color, alpha)` key, first-in first-out. Blocks of
 *  one colour and alpha share a group; a hot one always gets its own. */
export const paintGroups = (blocks: readonly BlockGroup[], ctx: PaintContext): PaintGroup[] => {
	const byKey = new Map<string, { color: string; alpha: number; hot: boolean; blocks: BlockGroup[] }>();
	for (const block of blocks) {
		const { color, alpha } = paintOf(block, ctx);
		const key = paintKey(color, alpha);
		const found = byKey.get(key);
		const hot = paintedHot(block, ctx.hotRibbon, ctx.hotBlock);
		if (found === undefined) byKey.set(key, { color, alpha, hot, blocks: [block] });
		else {
			found.blocks.push(block);
			found.hot = found.hot || hot;
		}
	}
	return [...byKey.values()];
};

/** ── ONE COLOUR, ONE ALPHA AT ANY PIXEL ────────────────────────────────────
 *  A colour's hot group and its standing group MEET: every sleeve of a
 *  corridor fans out over the same edge zone, so a hot chain's fans lie over
 *  the standing fans of the same colour (two blocks of one corridor, or the
 *  split unit over its own block's members). Two alphas of one colour over one
 *  pixel composite into a THIRD tone — neither the hover tone nor the standing
 *  one — which is exactly the "glow splits into shades" defect.
 *
 *  So a colour paints ONE silhouette at any point: the group named here is the
 *  one that survives where they meet (the HOT one, the thing the pointer is
 *  about), and every other group of that colour is painted with it CUT OUT
 *  (`svg.ts` masks it with the winner's shape). A colour with a single group
 *  needs no cut — `groups` of one colour never exceed the fill/hot pair.
 */
export const cutGroups = (groups: readonly PaintGroup[]): Map<string, number> => {
	const out = new Map<string, number>();
	groups.forEach((group, at) => {
		if (group.hot) out.set(group.color, at);
	});
	return out;
};
