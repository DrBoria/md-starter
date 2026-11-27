import { useCallback } from "react";
import type { ReactElement, ReactNode } from "react";
import { useVirtualList } from "./hooks/virtual-list.js";
import type { VirtualArgs } from "./hooks/virtual-list.js";
import { useDomObserver } from "@md-code/sections/default/data-display/CodeDiff/surface/hooks/observer.js";
import { useBoard } from "@md-code/sections/default/data-display/CodeDiff/board/provider.js";
import { readSlotHeights } from "./slot-heights.js";
import { Content, Scroller, Slot } from "./styles.js";

/**
 * The scroller's scrollbar geometry — a board knob with no semantic theme home,
 * fed as transient props (the `$rowHeight` pattern) so no raw pixel reaches the
 * styled template text (README §4.4).
 */
const SCROLLBAR_SIZE = 10;
const THUMB_RADIUS = 6;
const THUMB_BORDER = 2;

/**
 * The dumb windowed scroller. It owns the scroll element (the board reads a
 * pane's scrollTop to place ribbons), renders only the window's rows, and spaces
 * the rest with exact-height spacers. Row heights are observed for real.
 */

/** The scroller takes the windowing contract plus its own chrome knobs. */
export interface VirtualListProps extends VirtualArgs {
	readonly maxHeight: string;
	readonly rubber: boolean;
	readonly cap: boolean;
	readonly bounded: boolean;
	readonly renderRow: (index: number) => ReactNode;
}

/** Renders only the window's rows, spacing the rest with measured-height gaps. */
export const VirtualList = ({
	count,
	rowHeight,
	overscan,
	fullMount,
	maxHeight,
	rubber,
	cap,
	bounded,
	renderRow,
	onWindow,
}: VirtualListProps): ReactElement => {
	const { range, offsets, scroller, content, observeSlot } = useVirtualList({
		count,
		rowHeight,
		overscan,
		fullMount,
		onWindow,
	});
	const { chrome } = useBoard();

	// Every mounted slot is observed for its REAL height; the window re-decides
	// itself when the mounted set changes (range/count in the callback identity).
	const onSizes = useCallback((): void => {
		if (content.current !== null) readSlotHeights(content.current, observeSlot);
	}, [content, observeSlot, range.start, range.end, count]);
	useDomObserver({ root: content, selector: "[data-slot]", onChange: onSizes });

	const rows: ReactNode[] = [];
	for (let index = range.start; index < range.end; index += 1) {
		rows.push(
			<Slot key={index} data-slot={index}>
				{renderRow(index)}
			</Slot>,
		);
	}
	const topSpace = offsets[range.start] ?? 0;
	const bottomSpace = Math.max(0, (offsets[count] ?? 0) - (offsets[range.end] ?? 0));

	return (
		<Scroller
			ref={scroller}
			$rubber={rubber}
			$cap={cap}
			$maxHeight={maxHeight}
			$bounded={bounded}
			$scroll={SCROLLBAR_SIZE}
			$thumbRadius={THUMB_RADIUS}
			$thumbBorder={THUMB_BORDER}
			$edge={chrome.edge}
			$faint={chrome.faint}
		>
			<Content ref={content} $rubber={rubber}>
				<div style={{ height: topSpace }} />
				{rows}
				<div style={{ height: bottomSpace }} />
			</Content>
		</Scroller>
	);
};
