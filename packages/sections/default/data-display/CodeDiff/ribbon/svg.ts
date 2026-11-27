import type { MeasuredRibbon } from "./types.js";
import type { Box } from "@md-code/sections/default/data-display/CodeDiff/rows/types.js";
import type { Positioned } from "./hooks/position.js";
import type { ThemeInterface } from "@md/styles/types";
import type { RibbonContext } from "./context.js";
import type { Scene } from "./scene.js";
import { blockGroups, cutGroups, paintedBlocks, paintGroups } from "./plateau.js";
import { paintGroup, pathOf, silhouettePaths, SVG_NS } from "./paint.js";
import { RIBBON } from "@md-code/sections/default/data-display/CodeDiff/constants.js";

/**
 * The backdrop layers: corridor-only hints and the COMMIT ORDER over the
 * ribbon painters (`paint.ts` owns the colour groups: ONE group per colour, so
 * crossing shapes never stack their alpha).
 */

/**
 * One group-hint RIBBON: a hovered group HEADER lights its members with
 * row-height lanes — the SAME strip shape as a ribbon, never a 2px wire and
 * never a wash over rows outside the group. Members on two columns are joined;
 * a one-column group gets a stub at the corridor edge.
 */
/** The corridor-side edges of a hint lane: from this column towards its
 *  nearest neighbour (a 14px stub when the group lives in one column). */
const hintEdges = (ctx: RibbonContext, column: string, colBox: Box): { x1: number; x2: number } => {
	const centre = (colBox.left + colBox.right) / 2;
	const others = ctx.columnBoxes.filter((c): c is { id: string; box: Box } => c.id !== column && c.box !== null);
	const edge = (c: { id: string; box: Box }): number => (c.box.left > colBox.right ? c.box.left : c.box.right);
	if (others.length === 0) {
		const x1 = colBox.left <= centre ? colBox.right : colBox.left;
		return { x1, x2: x1 + (x1 === colBox.right ? RIBBON.HintStub : -RIBBON.HintStub) };
	}
	const twin = others.reduce((best, c) => (Math.abs(edge(c) - centre) < Math.abs(edge(best) - centre) ? c : best));
	const toRight = twin.box.left > colBox.right;
	return { x1: toRight ? colBox.right : colBox.left, x2: edge(twin) };
};

export const groupHintPath = (ctx: RibbonContext, key: string): SVGElement | null => {
	const [column, id] = key.split("::");
	if (column === undefined || id === undefined) return null;
	const box = ctx.lookup(column, id);
	const colBox = ctx.columnBoxes.find((c) => c.id === column)?.box;
	if (box === null || colBox == null) return null;
	const row = ctx.columns.find((c) => c.id === column)?.rows?.find((r) => String(r.id) === id);
	const color = ctx.tone.colorOfKey(row?.tone ?? "duplicate");
	const { x1, x2 } = hintEdges(ctx, column, colBox);
	const mx = (x1 + x2) / 2;
	const { top, bottom } = box;
	const path = pathOf(
		`M ${x1} ${top} C ${mx} ${top}, ${mx} ${top}, ${x2} ${top} L ${x2} ${bottom} C ${mx} ${bottom}, ${mx} ${bottom}, ${x1} ${bottom} Z`,
		color.fill,
	);
	path.setAttribute("data-group-hint", key);
	return path;
};

export interface CaptionGroupArgs {
	readonly shape: MeasuredRibbon;
	readonly theme: ThemeInterface;
}

/** A ribbon's caption: a top-layer text with a clamped, possibly truncated
 *  label. The full label is a <title> child when truncated (hover tooltip).
 *  `data-caption` keeps hover-chain resolution working from the caption. */
export const captionGroup = ({ shape, theme }: CaptionGroupArgs): SVGElement | null => {
	if (shape.caption === null || shape.label === null) return null;
	const caption = shape.caption;
	const text = document.createElementNS(SVG_NS, "text");
	text.setAttribute("x", String(caption.x));
	text.setAttribute("y", String(caption.y));
	text.setAttribute("text-anchor", "middle");
	text.setAttribute("font-size", String(RIBBON.CaptionFontSize));
	text.setAttribute("font-family", theme.font.family.text);
	// A caption rides its plateau OVER the band fill, so it uses the READABLE
	// board ink (`sectionContent`), never the softer `status.dim` ink: dim glyphs
	// over the pale wash were unreadable. The chain's intensity is carried by the
	// band fill, not by the text, so the same ink serves hot and standing states.
	text.setAttribute("fill", theme.colors.sectionContent);
	text.setAttribute("data-caption", shape.id);
	text.textContent = caption.text;
	if (caption.title !== undefined) {
		const title = document.createElementNS(SVG_NS, "title");
		title.textContent = caption.title;
		text.append(title);
	}
	return text;
};

/** Ensure a layer group exists inside the SVG, creating it once. */
export const layerGroup = (svg: SVGSVGElement, current: SVGGElement | null): SVGGElement => {
	if (current !== null) return current;
	const group = document.createElementNS(SVG_NS, "g");
	svg.append(group);
	return group;
};

/** Paint order: hints → colour groups (bodies + sleeves) → captions. */
export interface CommitLayers {
	readonly hints: SVGGElement | null;
	readonly blocks: SVGGElement | null;
	readonly captions: SVGGElement | null;
}

/** ONE cut: a LUMINANCE mask that keeps the group's OWN silhouette white and
 *  punches the winner's silhouette black. A mask (not a clip path) is what
 *  makes a hole safe — a chain's own fans overlap, and an even-odd clip would
 *  cancel them and re-open the hole it just cut.
 *
 *  The white canvas IS the group's own geometry, never a bounding rectangle:
 *  a rect would have to be sized in SVG user units the model does not know (a
 *  region too small silently HIDES paint outside it), while the group paints
 *  nothing outside its own shapes — so keeping exactly those is both enough and
 *  exact. `maskContentUnits` is user space so the paths land where they paint. */
const cutMask = (id: string, keep: readonly string[], cut: readonly string[]): SVGMaskElement => {
	const mask = document.createElementNS(SVG_NS, "mask");
	mask.setAttribute("id", id);
	mask.setAttribute("maskContentUnits", "userSpaceOnUse");
	mask.append(...keep.map((d) => pathOf(d, "#fff")), ...cut.map((d) => pathOf(d, "#000")));
	return mask;
};

export interface CommitArgs {
	readonly svg: SVGSVGElement;
	readonly layers: CommitLayers;
	readonly scene: Scene;
	readonly ctx: RibbonContext;
	readonly theme: ThemeInterface;
}

/** Commit a whole scene: hints, then ONE group per COLOUR (the bodies and
 *  sleeves of every block of that colour at its single alpha), then captions in
 *  a TOP layer. */
export const commitScene = ({
	svg,
	layers,
	scene,
	ctx,
	theme,
}: CommitArgs): { hints: SVGGElement; blocks: SVGGElement; captions: SVGGElement } => {
	const hints = layerGroup(svg, layers.hints);
	hints.replaceChildren(...scene.hints);
	const byId = new Map(scene.measured.map((entry) => [entry.ribbon.id, entry]));
	const unitsOf = (members: readonly string[]): Positioned[] =>
		members.flatMap((id) => {
			const unit = byId.get(id);
			return unit === undefined ? [] : [unit];
		});
	const blocks = layerGroup(svg, layers.blocks);
	// ONE unit hover lights ONE unit; only a hover on a block's body/caption
	// lights the whole block (`hotBlock`). The hot unit is split into its own
	// node so it can take the hot alpha without dragging its block along — and it
	// burns WHOLE: its own row on both sides, its connectors, its waist, its
	// plateau (see `paintedBlocks`).
	const hot = { hotRibbon: ctx.hotRibbon, hotBlock: ctx.hotBlock };
	const paint = paintGroups(paintedBlocks(blockGroups(scene.measured, hot), hot), { tone: ctx.tone, ...hot });
	const nodes = paint.map((group) => paintGroup({ group, unitsOf, ...hot }));
	// ONE COLOUR NEVER MEETS ITSELF AT TWO ALPHAS: the hot group of a colour owns
	// its silhouette, and every other group of that colour is painted with it cut
	// out — so a fan the two share shows ONE tone, never a composite of both.
	const occluders = cutGroups(paint);
	const defs = document.createElementNS(SVG_NS, "defs");
	defs.setAttribute("data-paint-cuts", "true");
	paint.forEach((group, at) => {
		const cutter = occluders.get(group.color);
		const winner = cutter === undefined ? undefined : paint[cutter];
		if (winner === undefined || cutter === at) return;
		const id = `md-code-cut-${at}`;
		defs.append(cutMask(id, silhouettePaths(group, unitsOf), silhouettePaths(winner, unitsOf)));
		nodes[at]?.setAttribute("mask", `url(#${id})`);
	});
	blocks.replaceChildren(defs, ...nodes);
	const captions = layerGroup(svg, layers.captions);
	captions.replaceChildren(
		...scene.measured
			.map(({ shape }) => captionGroup({ shape, theme }))
			.filter((node): node is SVGElement => node !== null),
	);
	return { hints, blocks, captions };
};
