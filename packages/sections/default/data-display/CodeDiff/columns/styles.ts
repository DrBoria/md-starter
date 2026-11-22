import styled from "styled-components";

// The column pane's paint: the folded-run button and the virtual scroller's
// chrome. Every block reads the board's feature theme; the heights/widths come
// from props so the pane stays measurable exactly as the layout expects.

/** A folded run: a dashed "… N lines" button spanning the column. */
export const Fold = styled.button<{ $rowHeight: number }>`
	position: relative;
	width: 100%;
	height: ${(p) => p.$rowHeight}px;
	line-height: ${(p) => p.$rowHeight}px;
	padding: 0;
	text-align: left;
	border: 0;
	border-top: 1px dashed ${(p) => p.theme.edge};
	border-bottom: 1px dashed ${(p) => p.theme.edge};
	background: ${(p) => p.theme.paper};
	color: ${(p) => p.theme.faint};
	font: italic 10.5px/${(p) => p.$rowHeight}px ${(p) => p.theme.mono};
	white-space: nowrap;
	cursor: pointer;
`;

/** The fold's label: sticky so it stays visible as the run scrolls sideways. */
export const FoldText = styled.span`
	position: sticky;
	left: 0;
	display: inline-block;
	padding: 0 8px;
`;

/** The scrolling viewport: horizontal pan plus a themed thin scrollbar. */
export const Scroller = styled.div<{ $rubber: boolean; $cap: boolean; $maxHeight: string; $bounded: boolean }>`
	overflow-x: ${(p) => (p.$rubber ? "hidden" : "auto")};
	overflow-y: auto;
	height: ${(p) => (p.$bounded ? "100%" : "auto")};
	max-height: ${(p) => (p.$cap || p.$bounded ? "100%" : p.$maxHeight)};
	scrollbar-width: thin;
	scrollbar-color: ${(p) => p.theme.edge} transparent;
	&::-webkit-scrollbar { width: 10px; height: 10px; }
	&::-webkit-scrollbar-track { background: transparent; }
	&::-webkit-scrollbar-thumb { background: ${(p) => p.theme.edge}; border-radius: 6px; border: 2px solid ${(p) => p.theme.paper}; }
	&::-webkit-scrollbar-thumb:hover { background: ${(p) => p.theme.faint}; }
	&::-webkit-scrollbar-corner { background: transparent; }
`;

/** The scrolled content rail: full width when rubber, else its rows' max width. */
export const Content = styled.div<{ $rubber: boolean }>`
	width: ${(p) => (p.$rubber ? "100%" : "max-content")};
	min-width: 100%;
`;

/** One mounted row slot, observed for its real height by the windowing hook. */
export const Slot = styled.div`
	width: 100%;
`;
