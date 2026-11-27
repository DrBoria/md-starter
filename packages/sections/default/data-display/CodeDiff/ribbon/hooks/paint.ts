import { useCallback, useLayoutEffect, useRef } from "react";
import type { RefObject } from "react";
import {
	measureLayout,
	layoutLookup,
	readScrollTops,
	layoutColumn,
	layoutRowBoxes,
	layoutFolds,
} from "@md-code/sections/default/data-display/CodeDiff/surface/measure.js";
import { sceneOf } from "@md-code/sections/default/data-display/CodeDiff/ribbon/scene.js";
import type { PaintedExtent } from "@md-code/sections/default/data-display/CodeDiff/ribbon/scene.js";
import { commitScene } from "@md-code/sections/default/data-display/CodeDiff/ribbon/svg.js";
import type { RibbonContext } from "@md-code/sections/default/data-display/CodeDiff/ribbon/context.js";
import type { ThemeInterface } from "@md/styles/types";

/**
 * Imperative paint of the backdrop: the scene (ribbon-scene) decides the washes
 * and lanes; this hook only commits them to the SVG. A focused chain is painted
 * in ONE uniform hot shade everywhere — bands, connectors, captions — never
 * stacked, never partial. The live DOM is measured every paint, so a
 * reveal/fold can never leave a ribbon pointing at a stale (or empty) position.
 */
export interface RibbonPaintArgs extends Omit<RibbonContext, "columnBoxes" | "lookup" | "rowBoxes" | "foldsOf"> {
	readonly root: RefObject<HTMLDivElement | null>;
	readonly layer: RefObject<SVGSVGElement | null>;
	readonly theme: ThemeInterface;
	readonly bandGap: number;
	/** Bumped whenever the content/size changes, so paint re-runs after a reveal. */
	readonly revision: number;
	/** Reports the painted extent after each commit so the board can size its
	 *  frame to it (growth is data the surface consumes, not a paint escape). */
	readonly onExtent?: ((extent: PaintedExtent | null) => void) | undefined;
}

export const useRibbonPaint = ({
	root,
	layer,
	columns,
	ribbons,
	tone,
	theme,
	rowHeight,
	bandGap,
	hotRibbon,
	hotBlock,
	hotRows,
	revision,
	onExtent,
}: RibbonPaintArgs): (() => void) => {
	const hintLayer = useRef<SVGGElement | null>(null);
	const blockLayer = useRef<SVGGElement | null>(null);
	const captionLayer = useRef<SVGGElement | null>(null);

	const paint = useCallback((): void => {
		const svg = layer.current;
		const element = root.current;
		if (svg === null || element === null) return;
		const layout = measureLayout(element, bandGap);
		// SCREEN coordinates: every scroll repaint re-reads the live scrollTops,
		// so a ribbon's ends are measured exactly where its rows are RIGHT NOW.
		// The backdrop itself never scrolls — one scroll (the code columns')
		// moves the rows and the repaint moves the ribbons by the same offset.
		const scrollTops = readScrollTops(element);
		const ctx: RibbonContext = {
			ribbons,
			columns,
			columnBoxes: columns.map((c) => ({ id: c.id, box: layoutColumn(layout, c.id) })),
			lookup: layoutLookup(layout, scrollTops),
			rowBoxes: layoutRowBoxes(layout, scrollTops),
			foldsOf: layoutFolds(layout, scrollTops),
			rowHeight,
			tone,
			hotRibbon,
			hotBlock,
			hotRows,
		};
		const scene = sceneOf(ctx);
		const layers = commitScene({
			svg,
			layers: { hints: hintLayer.current, blocks: blockLayer.current, captions: captionLayer.current },
			scene,
			ctx,
			theme,
		});
		hintLayer.current = layers.hints;
		blockLayer.current = layers.blocks;
		captionLayer.current = layers.captions;
		onExtent?.(scene.extent);
	}, [root, layer, columns, ribbons, tone, theme, rowHeight, bandGap, hotRibbon, hotBlock, hotRows, onExtent]);

	// Paint after every commit (hover, pick, reveal) and whenever the layout
	// revision bumps. Reading the live DOM inside paint makes this race-free.
	useLayoutEffect(() => {
		paint();
	}, [paint, revision]);

	return paint;
};
