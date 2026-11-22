import styled from "styled-components";

// The style blocks for the verdict panel in `DecisionPanel.tsx`. They read the
// report's local `theme` (../theme), not the `@md` contract — the overview is a
// standalone page and moves to the library contract in a later phase. Fixed
// sizes that remain are this panel's own structure (a 96px label column, a 10px
// bar), not theme rhythm.

// One signal row: label column, the weight bar, and the contribution number,
// fixed at 96/auto/120 so every row's track lines up.
export const Bar = styled.div`
	display: grid;
	grid-template-columns: 96px minmax(0, 1fr) 120px;
	align-items: center;
	gap: ${(p) => p.theme.space(2)};
	margin-bottom: 6px;
`;

// The bar's groove: a pill-shaped trough in the panel-alt colour.
export const Track = styled.div`
	position: relative;
	height: 10px;
	border-radius: 999px;
	background: ${(p) => p.theme.color.panelAlt};
	border: 1px solid ${(p) => p.theme.color.border};
	overflow: hidden;
`;

// The filled share of the bar; `$applied=false` dims it so a gate that did not
// fire is visually distinct from one that did.
export const Fill = styled.div`
	position: absolute;
	inset: 0 auto 0 0;
	width: ${(p) => `${Math.round(p.$score * 100)}%`};
	background: ${(p) => p.$color};
	opacity: ${(p) => (p.$applied ? 1 : 0.25)};
`;

// A wrapped row of evidence chips under a signal row.
export const ChipRow = styled.div`
	display: flex;
	flex-wrap: wrap;
	gap: 4px;
	margin: 0 0 10px 0;
`;

// One evidence chip: a monospace key/value pair on a panel-alt surface so it
// reads as data, not prose.
export const Chip = styled.span`
	font-family: ${(p) => p.theme.font.mono};
	font-size: 11px;
	padding: 1px 6px;
	border-radius: 4px;
	color: ${(p) => p.theme.color.textDim};
	background: ${(p) => p.theme.color.panelAlt};
	border: 1px solid ${(p) => p.theme.color.border};
`;

// The list of sentences explaining the verdict.
export const Why = styled.ul`
	margin: 0;
	padding-left: 18px;
	font-size: 12.5px;
	color: ${(p) => p.theme.color.textDim};
`;

// One sentence; a veto line takes the warn colour so the reason a high score was
// rejected stands out from ordinary evidence.
export const WhyLine = styled.li`
	margin-bottom: 3px;
	color: ${(p) => (p.$tone === "veto" ? p.theme.color.warn : p.$tone === "disagree" ? p.theme.color.textDim : p.theme.color.textDim)};
`;
