import { useCallback, useRef, useState } from "react";
import type { ReactElement } from "react";
import type { BoardProps } from "./types.js";
import { BoardProvider, useBoard } from "./provider.js";
import { Frame, templateOf } from "./layout.js";
import { BoardColumns } from "./columns.js";
import { Surface } from "@md-code/sections/default/data-display/CodeDiff/surface/index.js";
import { useSurfaceMeasure } from "@md-code/sections/default/data-display/CodeDiff/surface/hooks/measure.js";
import { useScrollRepaint, useSyncedScroll } from "@md-code/sections/default/data-display/CodeDiff/surface/hooks/scroll.js";
import { useRibbonTone } from "@md-code/sections/default/data-display/CodeDiff/ribbon/hooks/tone.js";
import { useRibbonChain } from "@md-code/sections/default/data-display/CodeDiff/ribbon/hooks/chain.js";
import { useRibbonPaint } from "@md-code/sections/default/data-display/CodeDiff/ribbon/hooks/paint.js";
import { useRibbonGeometry } from "@md-code/sections/default/data-display/CodeDiff/ribbon/hooks/geometry.js";
import { useRowGroups } from "@md-code/sections/default/data-display/CodeDiff/rows/hooks/groups.js";
import { useBoardFocus } from "./hooks/focus.js";
import { useBoardPointer, ribbonAt } from "./hooks/pointer.js";
import { elementOf } from "@md-code/sections/default/data-display/CodeDiff/surface/dom.js";
import { Actions } from "@md-code/sections/default/data-display/CodeDiff/components/Actions.js";
import { Toolbar } from "@md-code/sections/default/data-display/CodeDiff/components/atoms.js";

/**
 * The composition root: columns over a backdrop, ribbons painted between them.
 * It wires the features together through context and events; it holds no row,
 * column or ribbon logic of its own.
 */
const BoardInner = (): ReactElement => {
	const { config, theme, tones, state, emit, props } = useBoard();
	const root = useRef<HTMLDivElement | null>(null);
	const layer = useRef<SVGSVGElement | null>(null);
	const columns = props.columns;
	const ribbons = props.ribbons ?? [];

	const settleKey = `${columns.map((c) => c.id).join(",")}|${state.state.revealed}|${state.state.focusedRibbon}`;
	const { layout, measure, revision } = useSurfaceMeasure(root, config.bandGap, settleKey);
	const tone = useRibbonTone(ribbons, columns, theme, tones);
	const chain = useRibbonChain(ribbons);
	const groups = useRowGroups(columns);
	const focus = useBoardFocus({ ribbons, columns, chain, groups, pickedRibbon: state.state.focusedRibbon });

	// The board grows to its painted extent (the grown packing band): the paint
	// reports how far below/above the frame its ribbons and captions reach, and
	// the frame's min-height follows. Growth is downward-only, so this only ever
	// EXTENDS the board below the last row — never paints above the first.
	const [paintedBottom, setPaintedBottom] = useState<number | null>(null);
	const onExtent = useCallback((extent: { readonly bottom: number } | null): void => {
		const next = extent === null ? null : extent.bottom;
		setPaintedBottom((prev) => (prev === next || (prev !== null && next !== null && Math.abs(prev - next) < 0.5) ? prev : next));
	}, []);
	const frameMinHeight = config.boardHeight === undefined && paintedBottom !== null ? `${Math.ceil(paintedBottom)}px` : undefined;

	const paint = useRibbonPaint({ root, layer, columns, ribbons, tone, theme, rowHeight: config.rowHeight, bandGap: config.bandGap, hotRibbon: focus.hotRibbon, hotRows: focus.hotRows, revision, onExtent });
	useScrollRepaint(root, paint);
	useSyncedScroll(root, props.sync ?? []);
	const geometry = useRibbonGeometry({ ribbons, columns, layout, root: root.current, rowHeight: config.rowHeight });

	const pointer = useBoardPointer({ emit, chain, focusedRibbon: state.state.focusedRibbon, setFocused: state.setFocused, setHoverRow: focus.setHoverRow, setHoverRibbon: focus.setHoverRibbon, setHoverChar: focus.setHoverChar });
	const toolbarActions = (props.actions ?? []).filter((a) => a.placement === "toolbar");

	return (
		<>
			{toolbarActions.length === 0 ? null : (
				<Toolbar>
					<Actions actions={props.actions ?? []} entity="row" placement="toolbar" params={{ selected: state.state.selected }} emit={emit} />
				</Toolbar>
			)}
			<Frame ref={root} $template={templateOf(props)} $height={config.boardHeight} $minHeight={frameMinHeight} onPointerOver={pointer.onPointerOver} onPointerMove={pointer.onPointerOver} onPointerLeave={() => { focus.setHoverRow(null); focus.setHoverRibbon(null); }} onClick={pointer.onClick}>
				<BoardColumns props={props} connected={focus.connected} highlights={focus.highlights} hotRibbon={focus.hotRibbon} geometry={geometry} layout={layout} onLayout={measure} />
				<Surface
					ref={layer}
					onPointerOver={(e) => { const el = elementOf(e.target); const r = el === null ? null : ribbonAt(el, ribbons); if (r !== null) { focus.setHoverRibbon(r.id); focus.setHoverRow(null); emit("ribbon:mouseEnter", { ribbon: r }); } }}
					onPointerLeave={() => { focus.setHoverRibbon(null); emit("ribbon:mouseLeave", { ribbon: null }); }}
					onClick={(e) => { const el = elementOf(e.target); const r = el === null ? null : ribbonAt(el, ribbons); if (r !== null) { e.stopPropagation(); if (!emit("ribbon:click", { ribbon: r }).defaultPrevented) state.setFocused(state.state.focusedRibbon === r.id ? null : r.id); } }}
				/>
			</Frame>
		</>
	);
};

/** The board's entry: installs the composition provider and renders the inner
 *  root. `theme` is the derived feature theme the section hands it. */
export const Board = (props: BoardProps): ReactElement => (
	<BoardProvider props={props}>
		<BoardInner />
	</BoardProvider>
);

export default Board;
