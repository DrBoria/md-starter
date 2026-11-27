import type { Box } from "@md-code/sections/default/data-display/CodeDiff/rows/types.js";
import { anchorKey, anchorParts } from "./types.js";
import type { AnchorLookup, FoldBox, SurfaceLayout } from "./types.js";

/**
 * The pure measurement of the backdrop: every `[data-anchor]` inside every
 * `[data-column]`, in CONTENT coordinates (scroll removed), so a scroll only
 * repaints — never re-measures. No React, no observers — the hook feeds this
 * the live element and commits the result.
 */

const union = (a: Box | undefined, b: Box): Box =>
	a === undefined
		? b
		: {
				top: Math.min(a.top, b.top),
				bottom: Math.max(a.bottom, b.bottom),
				left: Math.min(a.left, b.left),
				right: Math.max(a.right, b.right),
			};

export const measureLayout = (root: HTMLElement, gap: number): SurfaceLayout => {
	const frame = root.getBoundingClientRect();
	const columns = new Map<string, Box>();
	const anchors = new Map<string, Box>();
	const folds = new Map<string, readonly FoldBox[]>();
	for (const column of root.querySelectorAll("[data-column]")) {
		const id = column.getAttribute("data-column") ?? "";
		const cell = column.getBoundingClientRect();
		columns.set(id, {
			top: cell.top - frame.top,
			bottom: cell.bottom - frame.top,
			left: cell.left - frame.left,
			right: cell.right - frame.left,
		});
		const pane = column.firstElementChild instanceof HTMLElement ? column.firstElementChild : null;
		const scrolled = pane === null ? 0 : pane.scrollTop;
		for (const element of column.querySelectorAll("[data-anchor]")) {
			const anchor = element.getAttribute("data-anchor");
			if (!anchor) continue;
			const rect = element.getBoundingClientRect();
			const box: Box = {
				top: rect.top - cell.top + scrolled + gap,
				bottom: rect.bottom - cell.top + scrolled - gap,
				left: rect.left - frame.left,
				right: rect.right - frame.left,
			};
			anchors.set(anchorKey(id, anchor), union(anchors.get(anchorKey(id, anchor)), box));
		}
		// Fold buttons: ONE row of screen space whatever they hide, so grouping
		// reads `count` to know how many rows are really left uncovered.
		const foldBoxes: FoldBox[] = [];
		for (const element of column.querySelectorAll("[data-fold]")) {
			const rect = element.getBoundingClientRect();
			const count = Number(element.getAttribute("data-fold-count")) || 1;
			foldBoxes.push({
				top: rect.top - cell.top + scrolled,
				bottom: rect.bottom - cell.top + scrolled,
				left: rect.left - frame.left,
				right: rect.right - frame.left,
				count,
			});
		}
		folds.set(id, foldBoxes);
	}
	return { columns, anchors, folds };
};

export const readScrollTops = (root: HTMLElement): Map<string, number> => {
	const tops = new Map<string, number>();
	for (const column of root.querySelectorAll("[data-column]")) {
		const id = column.getAttribute("data-column") ?? "";
		const pane = column.firstElementChild instanceof HTMLElement ? column.firstElementChild : null;
		tops.set(id, pane === null ? 0 : pane.scrollTop);
	}
	return tops;
};

export const layoutLookup =
	(layout: SurfaceLayout | null, scrollTops: ReadonlyMap<string, number>): AnchorLookup =>
	(column, id) => {
		const box = layout?.anchors.get(anchorKey(column, id));
		if (box === undefined) return null;
		const offset = scrollTops.get(column) ?? 0;
		return { top: box.top - offset, bottom: box.bottom - offset, left: box.left, right: box.right };
	};

export const layoutColumn = (layout: SurfaceLayout | null, column: string): Box | null =>
	layout?.columns.get(column) ?? null;

/** Every fold button of a column in SCREEN coordinates (content minus that
 *  column's scroll). Memoised per column: grouping walks the same corridor
 *  once per wall, not once per interval pair. */
export const layoutFolds = (
	layout: SurfaceLayout | null,
	scrollTops: ReadonlyMap<string, number>,
): ((column: string) => readonly FoldBox[]) => {
	const cache = new Map<string, readonly FoldBox[]>();
	return (column) => {
		const cached = cache.get(column);
		if (cached !== undefined) return cached;
		const offset = scrollTops.get(column) ?? 0;
		const boxes = (layout?.folds?.get(column) ?? []).map((box) => ({
			...box,
			top: box.top - offset,
			bottom: box.bottom - offset,
		}));
		cache.set(column, boxes);
		return boxes;
	};
};

/** Every measured ROW box in screen coordinates (the pane's scroll applied) —
 *  the band the rendered code occupies. This is the board's row bounds source:
 *  a column's own box is the whole scrollable pane, not the visible rows. Rows
 *  absent from the DOM are simply not in the layout, so they are not here.
 *  A ZERO-HEIGHT anchor is a folded row's measurement point, not a visible row:
 *  it is skipped so it can never extend the band (e.g. pull bounds.top above
 *  the first visible row). */
export const layoutRowBoxes = (layout: SurfaceLayout | null, scrollTops: ReadonlyMap<string, number>): Box[] => {
	if (layout === null) return [];
	const lookup = layoutLookup(layout, scrollTops);
	const boxes: Box[] = [];
	for (const key of layout.anchors.keys()) {
		const { column, id } = anchorParts(key);
		const box = lookup(column, id);
		if (box !== null && box.bottom - box.top > 0.5) boxes.push(box);
	}
	return boxes;
};

/** A stable fingerprint of a layout: identical geometry → identical key. */
export const layoutKey = (layout: SurfaceLayout): string =>
	[...layout.columns.entries()]
		.map(([id, b]) => `${id}:${b.top.toFixed(1)},${b.bottom.toFixed(1)},${b.left.toFixed(1)},${b.right.toFixed(1)}`)
		.join("|") +
	"#" +
	[...layout.anchors.entries()].map(([id, b]) => `${id}:${b.top.toFixed(1)},${b.bottom.toFixed(1)}`).join("|");
