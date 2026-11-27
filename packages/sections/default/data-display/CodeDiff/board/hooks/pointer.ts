import type { PointerEvent as ReactPointerEvent } from "react";
import type { Ribbon } from "@md-code/sections/default/data-display/CodeDiff/ribbon/types.js";
import type { RowRef } from "@md-code/sections/default/data-display/CodeDiff/rows/types.js";
import type { ChainApi } from "@md-code/sections/default/data-display/CodeDiff/ribbon/hooks/chain.js";
import type { Emitter } from "@md-code/sections/default/data-display/CodeDiff/board/events.js";
import { charAt } from "@md-code/sections/default/data-display/CodeDiff/rows/caret.js";
import { htmlOf } from "@md-code/sections/default/data-display/CodeDiff/surface/dom.js";

/**
 * The board's pointer handlers: hovering a row/word names its chain, clicking a
 * row picks (filters) its chain, and both are reported as events first — a
 * listener may preventDefault to replace the built-in behaviour.
 */
export interface PointerHandlers {
	readonly onPointerOver: (event: ReactPointerEvent<HTMLDivElement>) => void;
	readonly onClick: (event: ReactPointerEvent<HTMLDivElement>) => void;
}

export interface PointerArgs {
	readonly emit: Emitter["emit"];
	readonly chain: ChainApi;
	readonly focusedRibbon: string | null;
	readonly setFocused: (id: string | null) => void;
	readonly setHoverRow: (ref: RowRef | null) => void;
	readonly setHoverRibbon: (id: string | null) => void;
	readonly setHoverBlock: (id: string | null) => void;
	readonly setHoverChar: (char: number | undefined) => void;
}

/** The row a pointer event is over, or null. */
const rowAt = (target: HTMLElement): RowRef | null => {
	const cell = target.closest("[data-column]");
	const row = target.closest("[data-item]");
	if (!(cell instanceof HTMLElement) || !(row instanceof HTMLElement) || row.dataset.item === undefined) return null;
	return { column: cell.dataset.column ?? "", row: row.dataset.item };
};

export const useBoardPointer = ({
	emit,
	chain,
	focusedRibbon,
	setFocused,
	setHoverRow,
	setHoverRibbon,
	setHoverBlock,
	setHoverChar,
}: PointerArgs): PointerHandlers => ({
	onPointerOver: (event) => {
		const target = htmlOf(event.target);
		if (target === null || target.closest("svg") !== null) return;
		const ref = rowAt(target);
		if (ref === null) {
			setHoverRow(null);
			setHoverChar(undefined);
			return;
		}
		const anchor = target.closest("[data-anchor]");
		setHoverChar(charAt(anchor instanceof HTMLElement ? anchor : target, event.clientX, event.clientY));
		setHoverRow(ref);
		setHoverRibbon(null);
		// A row/word hover is never a block hover: the block stays standing.
		setHoverBlock(null);
	},
	onClick: (event) => {
		const target = htmlOf(event.target);
		if (target === null) return;
		if (target.closest("[data-action]") !== null || target.closest("[data-fold]") !== null) return;
		const ref = rowAt(target);
		if (ref === null) return;
		if (emit("row:click", { row: ref }).defaultPrevented) return;
		const c = chain.chainOfRow(ref);
		if (c !== null) setFocused(focusedRibbon === c.ribbon.id ? null : c.ribbon.id);
	},
});

/** The first id of a space-separated member chain (a block body's members). */
const firstMember = (members: string | null | undefined): string | undefined =>
	members?.trim().split(/\s+/)[0] || undefined;

/** Where a pointer landed: on ONE unit's sleeve, or on a whole block (its body
 *  or its caption). THE LAW: only `block` may burn every member; `unit` lights
 *  that ONE unit. */
export type HoverSource = "unit" | "block";

/** The hover source of an SVG target, or null outside the ribbon shapes. */
export const hoverSourceOf = (target: Element): HoverSource | null => {
	if (target.closest("[data-ribbon-members]") !== null || target.closest("[data-caption]") !== null) return "block";
	if (target.closest("[data-ribbon]") !== null) return "unit";
	return null;
};

/** The ribbon a pointer event is over: its SVG group carries data-ribbon; a
 *  caption in the top layer carries data-caption; a block BODY carries the ids
 *  of its members and behaves as its FIRST member (the chain a hover on the
 *  former top unit resolved to). */
export const ribbonAt = (target: Element, ribbons: readonly Ribbon[]): Ribbon | null => {
	const owner = target.closest("[data-ribbon]");
	const caption = target.closest("[data-caption]");
	const block = target.closest("[data-ribbon-members]");
	const id =
		owner?.getAttribute("data-ribbon") ??
		caption?.getAttribute("data-caption") ??
		firstMember(block?.getAttribute("data-ribbon-members"));
	return id == null ? null : (ribbons.find((r) => r.id === id) ?? null);
};
