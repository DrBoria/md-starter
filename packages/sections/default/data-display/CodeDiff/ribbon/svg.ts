import type { Ribbon, MeasuredRibbon } from "./types.js";
import type { Box } from "@md-code/sections/default/data-display/CodeDiff/rows/types.js";
import type { ToneApi } from "./hooks/tone.js";
import type { ThemeInterface } from "@md/styles/types";
import type { RibbonContext } from "./context.js";
import type { Scene } from "./scene.js";
import { RIBBON } from "@md-code/sections/default/data-display/CodeDiff/constants.js";

/**
 * The SVG writers of the backdrop: one group per ribbon (its ONE unbroken
 * path + caption) and corridor-only group hints. Pure DOM writes. A focused
 * chain is painted in ONE uniform hot shade. There are no separate row fills:
 * the ribbon itself covers its rows. Every colour and the caption font come
 * from the nearest `@md` contract theme.
 */

const NS = "http://www.w3.org/2000/svg";

const pathOf = (d: string, fill: string): SVGPathElement => {
	const path = document.createElementNS(NS, "path");
	path.setAttribute("d", d);
	path.setAttribute("fill", fill);
	path.setAttribute("stroke", "none");
	return path;
};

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
	const path = pathOf(`M ${x1} ${top} C ${mx} ${top}, ${mx} ${top}, ${x2} ${top} L ${x2} ${bottom} C ${mx} ${bottom}, ${mx} ${bottom}, ${x1} ${bottom} Z`, color.fill);
	path.setAttribute("data-group-hint", key);
	return path;
};

export interface RibbonGroupArgs {
	readonly ribbon: Ribbon;
	readonly shape: MeasuredRibbon;
	readonly tone: ToneApi;
	readonly hot: boolean;
}

/** One ribbon's group: its connectors, in one shade. Captions live in their
 *  own TOP layer (see captionGroup) so no later ribbon paints over them. A
 *  ribbon whose caption was DROPPED (a thin, crowded lane with no glyph band)
 *  still names itself via a `<title>` tooltip — same entity, same data-ribbon
 *  chain, only the painted caption is conditional on the slot height. */
export const ribbonGroup = ({ ribbon, shape, tone, hot }: RibbonGroupArgs): SVGGElement => {
	const fill = hot ? tone.hotOf(ribbon) : tone.fillOf(ribbon);
	const group = document.createElementNS(NS, "g");
	group.setAttribute("data-ribbon", shape.id);
	group.setAttribute("data-hot", hot ? "true" : "false");
	for (const connector of shape.connectors) group.append(pathOf(connector.path, fill));
	if (shape.caption === null && shape.label !== null) {
		const title = document.createElementNS(NS, "title");
		title.textContent = shape.label;
		group.append(title);
	}
	return group;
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
	const text = document.createElementNS(NS, "text");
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
		const title = document.createElementNS(NS, "title");
		title.textContent = caption.title;
		text.append(title);
	}
	return text;
};

/** Ensure a layer group exists inside the SVG, creating it once. */
export const layerGroup = (svg: SVGSVGElement, current: SVGGElement | null): SVGGElement => {
	if (current !== null) return current;
	const group = document.createElementNS(NS, "g");
	svg.append(group);
	return group;
};

export interface CommitArgs {
	readonly svg: SVGSVGElement;
	readonly layers: { hints: SVGGElement | null; ribbons: SVGGElement | null; captions: SVGGElement | null };
	readonly scene: Scene;
	readonly ctx: RibbonContext;
	readonly theme: ThemeInterface;
}

/** Commit a whole scene to the SVG: corridor hints, then the ribbons, then the
 *  captions in a TOP layer — every caption paints after every ribbon path. */
export const commitScene = ({ svg, layers, scene, ctx, theme }: CommitArgs): { hints: SVGGElement; ribbons: SVGGElement; captions: SVGGElement } => {
	const hints = layerGroup(svg, layers.hints);
	hints.replaceChildren(...scene.hints);
	const ribbons = layerGroup(svg, layers.ribbons);
	ribbons.replaceChildren(...scene.measured.map(({ ribbon, shape }) => ribbonGroup({ ribbon, shape, tone: ctx.tone, hot: ctx.hotRibbon === ribbon.id })));
	const captions = layerGroup(svg, layers.captions);
	captions.replaceChildren(...scene.measured.map(({ shape }) => captionGroup({ shape, theme })).filter((node): node is SVGElement => node !== null));
	return { hints, ribbons, captions };
};
