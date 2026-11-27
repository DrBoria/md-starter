import styled from "styled-components";

// The column pane's paint: the folded-run button and the virtual scroller's
// chrome. Every block reads the nearest `@md` contract theme; the heights/widths
// come from props so the pane stays measurable exactly as the layout expects.
// The scrollbar's pixel geometry (track/thumb sizes) is a board knob with no
// semantic theme home, fed as transient props from `virtual-list.tsx`.

/** A folded run: a dashed "… N lines" button spanning the column. */
export const Fold = styled.button<{ $rowHeight: number; $edge: string; $faint: string }>`
	position: relative;
	width: 100%;
	height: ${({ $rowHeight }) => $rowHeight}px;
	line-height: ${({ $rowHeight }) => $rowHeight}px;
	padding: 0;
	text-align: left;
	border: 0;
	border-top: ${({ theme }) => theme.border.size} dashed ${({ $edge }) => $edge};
	border-bottom: ${({ theme }) => theme.border.size} dashed ${({ $edge }) => $edge};
	background: ${({ theme }) => theme.colors.section};
	color: ${({ $faint }) => $faint};
	font-style: italic;
	font-size: ${({ theme }) => theme.font.sizes.small};
	font-family: ${({ theme }) => theme.font.family.text};
	white-space: nowrap;
	cursor: pointer;
`;

/** The fold's label: sticky so it stays visible as the run scrolls sideways. */
export const FoldText = styled.span`
	position: sticky;
	left: 0;
	display: inline-block;
	padding: 0 ${({ theme }) => theme.offsets.elementContent};
`;

/** The scrolling viewport: horizontal pan plus a themed thin scrollbar. */
export const Scroller = styled.div<{
	$rubber: boolean;
	$cap: boolean;
	$maxHeight: string;
	$bounded: boolean;
	$scroll: number;
	$thumbRadius: number;
	$thumbBorder: number;
	$edge: string;
	$faint: string;
}>`
	overflow: ${({ $rubber }) => ($rubber ? "hidden" : "auto")} auto;
	${({ $bounded }) => `height: ${$bounded ? "100%" : "auto"};`}
	${({ $cap, $bounded, $maxHeight }) => `max-height: ${$cap || $bounded ? "100%" : $maxHeight};`}
	scrollbar-width: thin;
	scrollbar-color: ${({ $edge }) => $edge} transparent;

	&::-webkit-scrollbar {
		width: ${({ $scroll }) => $scroll}px;
		height: ${({ $scroll }) => $scroll}px;
	}

	&::-webkit-scrollbar-track {
		background: transparent;
	}

	&::-webkit-scrollbar-thumb {
		background: ${({ $edge }) => $edge};
		border-radius: ${({ $thumbRadius }) => $thumbRadius}px;
		border: ${({ $thumbBorder }) => $thumbBorder}px solid ${({ theme }) => theme.colors.section};
	}

	&::-webkit-scrollbar-thumb:hover {
		background: ${({ $faint }) => $faint};
	}

	&::-webkit-scrollbar-corner {
		background: transparent;
	}
`;

/** The scrolled content rail: full width when rubber, else its rows' max width. */
export const Content = styled.div<{ $rubber: boolean }>`
	${({ $rubber }) => `width: ${$rubber ? "100%" : "max-content"};`}
	min-width: 100%;
`;

/** One mounted row slot, observed for its real height by the windowing hook. */
export const Slot = styled.div`
	width: 100%;
`;
