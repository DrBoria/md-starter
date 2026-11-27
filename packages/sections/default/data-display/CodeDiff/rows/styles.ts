import styled from "styled-components";
import { ROW_METRICS } from "@md-code/sections/default/data-display/CodeDiff/constants.js";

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
	${({ $selected, theme }) =>
		$selected === true
			? `box-shadow: inset ${ROW_METRICS.SelectionBarWidth}px 0 0 ${theme.colors.sectionContent};`
			: ""}
`;

/** The code line: mono text sized by the board's row height. */
export const Line = styled.div<{
	$rubber: boolean;
	$rowHeight: number;
	$mirrored: boolean;
	$indent: number;
	$tabSize: number;
}>`
	display: flex;
	width: 100%;
	${({ $rubber }) => `min-width: ${$rubber ? "0" : "max-content"};`}
	overflow: ${({ $rubber }) => ($rubber ? "hidden" : "visible")};
	white-space: pre;
	tab-size: ${({ $tabSize }) => $tabSize};
	font-family: ${({ theme }) => theme.font.family.text};
	font-size: ${({ theme }) => theme.font.sizes.regular};
	line-height: ${({ $rowHeight }) => $rowHeight}px;
	padding-left: ${({ $indent }) => $indent * ROW_METRICS.IndentSize}px;
`;

/** The number gutter: sticky so it stays visible on horizontal scroll. */
export const Plate = styled.span<{
	$mirrored: boolean;
	$plate: number;
	$faint: string;
	$edge: string;
	$zPlate: number;
}>`
	position: sticky;
	${({ $mirrored }) => `left: ${$mirrored ? "auto" : 0};`}
	${({ $mirrored }) => `right: ${$mirrored ? 0 : "auto"};`}
	flex: 0 0 ${({ $plate }) => $plate}px;
	padding: 0 ${({ theme }) => theme.offsets.elementContent};
	text-align: right;
	order: ${({ $mirrored }) => ($mirrored ? 2 : 0)};
	background: ${({ theme }) => theme.colors.overlay};
	color: ${({ $faint }) => $faint};
	z-index: ${({ $zPlate }) => $zPlate};
	border-right: ${({ $mirrored, $edge, theme }) => ($mirrored ? "0" : `${theme.border.size} solid ${$edge}`)};
	border-left: ${({ $mirrored, $edge, theme }) => ($mirrored ? `${theme.border.size} solid ${$edge}` : "0")};
`;

/** The code text: the flexible middle of a line, heavier for group headers. */
export const Text = styled.span<{ $rubber: boolean; $header?: boolean }>`
	display: inline-block;
	position: relative;
	flex: 1 1 auto;
	min-width: 0;
	padding: 0 ${({ theme }) => theme.offsets.elementContent};
	font-weight: ${({ $header, theme }) => ($header === true ? theme.font.weight.title : theme.font.weight.text)};
	text-shadow: ${({ theme }) => theme.shadows.content};
	${({ $rubber }) => ($rubber ? "overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" : "")}
`;

/** A zero-size anchor positioned at a counter's column for the badge to hang on. */
export const CounterAnchor = styled.span`
	position: absolute;
	top: 0;
	width: 0;
	height: 0;
`;

/** The counter badge: a small pill floating over the code at its anchor. */
export const CounterBadge = styled.span<{ $pad: number; $edge: string; $zBadge: number; $center: string }>`
	position: absolute;
	left: 0;
	top: 0;
	transform: ${({ $center }) => $center};
	z-index: ${({ $zBadge }) => $zBadge};
	padding: 0 ${({ $pad }) => $pad}px;
	border: ${({ theme }) => theme.border.size} solid ${({ $edge }) => $edge};
	border-radius: ${({ theme }) => theme.border.radius};
	background: ${({ theme }) => theme.colors.overlay};
	color: ${({ theme }) => theme.colors.sectionContent};
	font-weight: ${({ theme }) => theme.font.weight.title};
	font-size: calc(${({ theme }) => theme.font.sizes.small} - 1px);
	line-height: ${({ theme }) => theme.font.sizes.large};
	font-family: ${({ theme }) => theme.font.family.text};
	white-space: nowrap;
`;

/** The explanation note under a row, indented to clear the number gutter. */
export const Explanation = styled.div<{ $ink: string; $lineHeight: number; $plate: number }>`
	padding: 0 ${({ theme }) => theme.offsets.elementContent} ${({ theme }) => theme.offsets.betweenElements}
		calc(${({ $plate }) => $plate}px + ${({ theme }) => theme.offsets.elementContent});
	font-style: italic;
	font-size: ${({ theme }) => theme.font.sizes.small};
	line-height: ${({ $lineHeight }) => $lineHeight}px;
	font-family: ${({ theme }) => theme.font.family.text};
	color: ${({ $ink }) => $ink};
	white-space: pre-wrap;
	word-break: break-word;
`;

/* The selection checkbox: a small square on the left of the plate (the merge
   "stage" cue). Clicking it toggles the row in the controller's selection; it
   carries data-action so the board never also reads it as a row click. */
export const SelectBox = styled.button<{
	$on?: boolean;
	$size: number;
	$fontSize: number;
	$lineHeight: number;
	$edge: string;
	$zBadge: number;
	$checkInk: string;
}>`
	position: absolute;
	top: ${({ theme }) => theme.offsets.betweenElements};
	left: ${({ theme }) => theme.offsets.betweenElements};
	width: ${({ $size }) => $size}px;
	height: ${({ $size }) => $size}px;
	padding: 0;
	border: ${({ theme }) => theme.border.size} solid
		${({ $on, $edge, theme }) => ($on === true ? theme.colors.sectionContent : $edge)};
	border-radius: ${({ theme }) => theme.border.radius};
	background: ${({ $on, theme }) => ($on === true ? theme.colors.sectionContent : "transparent")};
	color: ${({ $checkInk }) => $checkInk};
	font-size: ${({ $fontSize }) => $fontSize}px;
	line-height: ${({ $lineHeight }) => $lineHeight};
	font-family: ${({ theme }) => theme.font.family.text};
	cursor: pointer;
	z-index: ${({ $zBadge }) => $zBadge};
`;

/** The action slot above the plate: lives in the gutter so it never covers code. */
export const Above = styled.div<{ $mirrored: boolean; $zAbove: number }>`
	position: absolute;
	top: 0;

	/* The action lives in the NUMBER GUTTER of its own row — it never covers
	   code, neither its own line nor the neighbour's. */
	${({ $mirrored, theme }) => `left: ${$mirrored ? "auto" : theme.offsets.betweenElements};`}
	${({ $mirrored, theme }) => `right: ${$mirrored ? theme.offsets.betweenElements : "auto"};`}
	z-index: ${({ $zAbove }) => $zAbove};
	display: inline-flex;
	gap: ${({ theme }) => theme.offsets.betweenElements};
`;

/** The action slot inside the line: pinned to the right edge, vertically centred. */
export const InsideEnd = styled.span<{ $zBadge: number }>`
	position: absolute;
	top: 0;
	right: 0;
	display: inline-flex;
	align-items: center;
	gap: ${({ theme }) => theme.offsets.betweenElements};
	height: 100%;
	padding: 0 ${({ theme }) => theme.offsets.betweenElements};
	z-index: ${({ $zBadge }) => $zBadge};
`;

/** A painted word range: a highlighted span, underlined and optionally outlined. */
export const Paint = styled.span<{ $strong?: boolean; $paint?: string }>`
	background: ${({ $paint, theme }) => $paint ?? theme.colors.highlighted};
	border-radius: calc(${({ theme }) => theme.border.radius} - 1px);
	text-decoration: underline;
	box-decoration-break: clone;
	text-shadow: ${({ theme }) => theme.shadows.content};
	${({ $strong, theme }) => ($strong === true ? `outline: ${theme.border.size} solid currentColor;` : "")}
`;
