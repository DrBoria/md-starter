import styled from "styled-components";

// The style blocks for the verdict panel in `DecisionPanel.tsx`. They read the
// nearest `@md` contract zone theme, not a local palette. Fixed sizes that
// remain are this panel's own structure (a 96px label column, a 10px bar), not
// theme rhythm.

// One signal row: label column, the weight bar, and the contribution number,
// fixed at 96/auto/120 so every row's track lines up.
export const Bar = styled.div`
	display: grid;
	grid-template-columns: 96px minmax(0, 1fr) 120px;
	align-items: center;
	gap: ${(p) => p.theme.offsets.elementContent};
	margin-bottom: 6px;
`;

// The bar's groove: a pill-shaped trough in the overlay colour.
export const Track = styled.div`
	position: relative;
	height: 10px;
	border-radius: 999px;
	background: ${(p) => p.theme.colors.overlay};
	border: ${(p) => p.theme.border.size} solid
		${(p) => p.theme.colors.status?.edge?.background ?? p.theme.colors.highlighted};
	overflow: hidden;
`;

// The filled share of the bar; `$applied=false` dims it so a gate that did not
// fire is visually distinct from one that did.
export const Fill = styled.div<{ $score: number; $color?: string; $applied?: boolean }>`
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
	margin: 0 0 10px;
`;

// One evidence chip: a monospace key/value pair on an overlay surface so it reads
// as data, not prose. The zone's `text` role is monospace.
export const Chip = styled.span`
	font-family: ${(p) => p.theme.font.family.text};
	font-size: 11px;
	padding: 1px 6px;
	border-radius: 4px;
	color: ${(p) => p.theme.colors.status?.dim?.content ?? p.theme.colors.sectionContent};
	background: ${(p) => p.theme.colors.overlay};
	border: ${(p) => p.theme.border.size} solid
		${(p) => p.theme.colors.status?.edge?.background ?? p.theme.colors.highlighted};
`;

// The list of sentences explaining the verdict.
export const Why = styled.ul`
	margin: 0;
	padding-left: 18px;
	font-size: 12.5px;
	color: ${(p) => p.theme.colors.status?.dim?.content ?? p.theme.colors.sectionContent};
`;

// One sentence; a veto line takes the warn colour so the reason a high score was
// rejected stands out from ordinary evidence.
export const WhyLine = styled.li<{ $tone?: string }>`
	margin-bottom: 3px;
	color: ${(p) =>
		p.$tone === "veto"
			? (p.theme.colors.status?.warn?.content ?? p.theme.colors.sectionContent)
			: (p.theme.colors.status?.dim?.content ?? p.theme.colors.sectionContent)};
`;

// The leading "Fix." mark, painted in the zone's ok ink.
export const FixMark = styled.strong`
	color: ${(p) => p.theme.colors.status?.ok?.content ?? p.theme.colors.sectionContent};
`;
