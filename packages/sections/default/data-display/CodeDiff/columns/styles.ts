import styled from "styled-components";

// The column pane's paint: the folded-run button and the virtual scroller's
// chrome. Every block reads the nearest `@md` contract theme; the heights/widths
// come from props so the pane stays measurable exactly as the layout expects.
// The scrollbar's pixel geometry (track/thumb sizes) is a board knob with no
// semantic theme home, fed as transient props from `virtual-list.tsx`.

/** A folded run: a dashed "… N lines" button spanning the column. */
export const Fold = styled.button<{ $rowHeight: number }>`
	position: relative;
	width: 100%;
	height: ${(p) => p.$rowHeight}px;
	line-height: ${(p) => p.$rowHeight}px;
	padding: 0;
	text-align: left;
	border: 0;
	border-top: ${(p) => p.theme.border.size} dashed ${(p) => p.theme.colors.status?.edge?.background ?? p.theme.colors.section};
	border-bottom: ${(p) => p.theme.border.size} dashed ${(p) => p.theme.colors.status?.edge?.background ?? p.theme.colors.section};
	background: ${(p) => p.theme.colors.section};
	color: ${(p) => p.theme.colors.status?.faint?.content ?? p.theme.colors.sectionContent};
	font-style: italic;
	font-size: ${(p) => p.theme.font.sizes.small};
	font-family: ${(p) => p.theme.font.family.text};
	white-space: nowrap;
	cursor: pointer;
`;

/** The fold's label: sticky so it stays visible as the run scrolls sideways. */
export const FoldText = styled.span`
	position: sticky;
	left: 0;
	display: inline-block;
	padding: 0 ${(p) => p.theme.offsets.elementContent};
`;

/** The scrolling viewport: horizontal pan plus a themed thin scrollbar. */
export const Scroller = styled.div<{ $rubber: boolean; $cap: boolean; $maxHeight: string; $bounded: boolean; $scroll: number; $thumbRadius: number; $thumbBorder: number }>`
	overflow-x: ${(p) => (p.$rubber ? "hidden" : "auto")};
	overflow-y: auto;
	height: ${(p) => (p.$bounded ? "100%" : "auto")};
	max-height: ${(p) => (p.$cap || p.$bounded ? "100%" : p.$maxHeight)};
	scrollbar-width: thin;
	scrollbar-color: ${(p) => p.theme.colors.status?.edge?.background ?? p.theme.colors.section} transparent;
	&::-webkit-scrollbar { width: ${(p) => p.$scroll}px; height: ${(p) => p.$scroll}px; }
	&::-webkit-scrollbar-track { background: transparent; }
	&::-webkit-scrollbar-thumb { background: ${(p) => p.theme.colors.status?.edge?.background ?? p.theme.colors.section}; border-radius: ${(p) => p.$thumbRadius}px; border: ${(p) => p.$thumbBorder}px solid ${(p) => p.theme.colors.section}; }
	&::-webkit-scrollbar-thumb:hover { background: ${(p) => p.theme.colors.status?.faint?.content ?? p.theme.colors.sectionContent}; }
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
