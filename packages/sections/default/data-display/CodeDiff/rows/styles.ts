import styled from "styled-components";

// The row's paint: the plate, the code line, counters, explanation, the merge
// select box and the action slots, plus the painted word range. Every colour and
// every size reads the nearest `@md` contract theme (README §5); the only numbers
// here come from data/config props ($rowHeight, $indent) or from the handful of
// geometry knobs fed from JS constants in `rows/index.tsx` ($plate, $size, …),
// because a board has control dimensions the contract has no semantic home for.

/** The row container: no background wash, only a selection bar on the plate. */
export const Entry = styled.div<{ $selected?: boolean }>`
	width: 100%;
	position: relative;
	/* Rows carry NO background wash: the comparison is shown by ribbons and
	   word marks only. A tinted rectangle behind half the code is noise. */
	${(p) => (p.$selected === true ? `box-shadow: inset 3px 0 0 ${p.theme.colors.sectionContent};` : "")}
`;

/** The code line: mono text sized by the board's row height. */
export const Line = styled.div<{ $rubber: boolean; $rowHeight: number; $mirrored: boolean; $indent: number }>`
	display: flex;
	width: 100%;
	min-width: ${(p) => (p.$rubber ? "0" : "max-content")};
	overflow: ${(p) => (p.$rubber ? "hidden" : "visible")};
	white-space: pre;
	tab-size: 2;
	font-family: ${(p) => p.theme.font.family.text};
	font-size: ${(p) => p.theme.font.sizes.regular};
	line-height: ${(p) => p.$rowHeight}px;
	padding-left: ${(p) => p.$indent * 16}px;
`;

/** The number gutter: sticky so it stays visible on horizontal scroll. */
export const Plate = styled.span<{ $mirrored: boolean; $plate: number }>`
	position: sticky;
	left: ${(p) => (p.$mirrored ? "auto" : 0)};
	right: ${(p) => (p.$mirrored ? 0 : "auto")};
	flex: 0 0 ${(p) => p.$plate}px;
	padding: 0 ${(p) => p.theme.offsets.elementContent};
	text-align: right;
	order: ${(p) => (p.$mirrored ? 2 : 0)};
	background: ${(p) => p.theme.colors.overlay};
	color: ${(p) => p.theme.colors.status?.faint?.content ?? p.theme.colors.sectionContent};
	z-index: ${(p) => p.theme.zIndex.boardPlate};
	border-right: ${(p) => (p.$mirrored ? "0" : `${p.theme.border.size} solid ${p.theme.colors.status?.edge?.background ?? p.theme.colors.section}`)};
	border-left: ${(p) => (p.$mirrored ? `${p.theme.border.size} solid ${p.theme.colors.status?.edge?.background ?? p.theme.colors.section}` : "0")};
`;

/** The code text: the flexible middle of a line, heavier for group headers. */
export const Text = styled.span<{ $rubber: boolean; $header?: boolean }>`
	display: inline-block;
	position: relative;
	flex: 1 1 auto;
	min-width: 0;
	padding: 0 ${(p) => p.theme.offsets.elementContent};
	font-weight: ${(p) => (p.$header === true ? p.theme.font.weight.title : p.theme.font.weight.text)};
	text-shadow: ${(p) => p.theme.shadows.content};
	${(p) => (p.$rubber ? "overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" : "")}
`;

/** A zero-size anchor positioned at a counter's column for the badge to hang on. */
export const CounterAnchor = styled.span`
	position: absolute;
	top: 0;
	width: 0;
	height: 0;
`;

/** The counter badge: a small pill floating over the code at its anchor. */
export const CounterBadge = styled.span<{ $pad: number }>`
	position: absolute;
	left: 0;
	top: 0;
	transform: translate(-50%, -50%);
	z-index: ${(p) => p.theme.zIndex.boardBadge};
	padding: 0 ${(p) => p.$pad}px;
	border: ${(p) => p.theme.border.size} solid ${(p) => p.theme.colors.status?.edge?.background ?? p.theme.colors.section};
	border-radius: ${(p) => p.theme.border.radius};
	background: ${(p) => p.theme.colors.overlay};
	color: ${(p) => p.theme.colors.sectionContent};
	font-weight: ${(p) => p.theme.font.weight.title};
	font-size: calc(${(p) => p.theme.font.sizes.small} - 1px);
	line-height: ${(p) => p.theme.font.sizes.large};
	font-family: ${(p) => p.theme.font.family.text};
	white-space: nowrap;
`;

/** The explanation note under a row, indented to clear the number gutter. */
export const Explanation = styled.div<{ $ink?: string; $lineHeight: number; $plate: number }>`
	padding: 0 ${(p) => p.theme.offsets.elementContent} ${(p) => p.theme.offsets.betweenElements} calc(${(p) => p.$plate}px + ${(p) => p.theme.offsets.elementContent});
	font-style: italic;
	font-size: ${(p) => p.theme.font.sizes.small};
	line-height: ${(p) => p.$lineHeight}px;
	font-family: ${(p) => p.theme.font.family.text};
	color: ${(p) => p.$ink ?? (p.theme.colors.status?.dim?.content ?? p.theme.colors.sectionContent)};
	white-space: pre-wrap;
	word-break: break-word;
`;

/* The selection checkbox: a small square on the left of the plate (the merge
   "stage" cue). Clicking it toggles the row in the controller's selection; it
   carries data-action so the board never also reads it as a row click. */
export const SelectBox = styled.button<{ $on?: boolean; $size: number; $fontSize: number; $lineHeight: number }>`
	position: absolute;
	top: ${(p) => p.theme.offsets.betweenElements};
	left: ${(p) => p.theme.offsets.betweenElements};
	width: ${(p) => p.$size}px;
	height: ${(p) => p.$size}px;
	padding: 0;
	border: ${(p) => p.theme.border.size} solid ${(p) => (p.$on === true ? p.theme.colors.sectionContent : (p.theme.colors.status?.edge?.background ?? p.theme.colors.section))};
	border-radius: ${(p) => p.theme.border.radius};
	background: ${(p) => (p.$on === true ? p.theme.colors.sectionContent : "transparent")};
	color: ${(p) => p.theme.colors.section};
	font-size: ${(p) => p.$fontSize}px;
	line-height: ${(p) => p.$lineHeight};
	font-family: ${(p) => p.theme.font.family.text};
	cursor: pointer;
	z-index: ${(p) => p.theme.zIndex.boardBadge};
`;

/** The action slot above the plate: lives in the gutter so it never covers code. */
export const Above = styled.div<{ $mirrored: boolean }>`
	position: absolute;
	top: 0;
	/* The action lives in the NUMBER GUTTER of its own row — it never covers
	   code, neither its own line nor the neighbour's. */
	left: ${(p) => (p.$mirrored ? "auto" : p.theme.offsets.betweenElements)};
	right: ${(p) => (p.$mirrored ? p.theme.offsets.betweenElements : "auto")};
	z-index: ${(p) => p.theme.zIndex.boardAbove};
	display: inline-flex;
	gap: ${(p) => p.theme.offsets.betweenElements};
`;

/** The action slot inside the line: pinned to the right edge, vertically centred. */
export const InsideEnd = styled.span`
	position: absolute;
	top: 0;
	right: 0;
	display: inline-flex;
	align-items: center;
	gap: ${(p) => p.theme.offsets.betweenElements};
	height: 100%;
	padding: 0 ${(p) => p.theme.offsets.betweenElements};
	z-index: ${(p) => p.theme.zIndex.boardBadge};
`;

/** A painted word range: a highlighted span, underlined and optionally outlined. */
export const Paint = styled.span<{ $strong?: boolean; $paint?: string }>`
	background: ${(p) => p.$paint ?? p.theme.colors.highlighted};
	border-radius: calc(${(p) => p.theme.border.radius} - 1px);
	text-decoration: underline;
	box-decoration-break: clone;
	text-shadow: ${(p) => p.theme.shadows.content};
	${(p) => (p.$strong === true ? "outline: 1px solid currentColor;" : "")}
`;

