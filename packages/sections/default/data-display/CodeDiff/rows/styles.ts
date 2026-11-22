import styled from "styled-components";

// The row's paint: the plate, the code line, counters, explanation, the merge
// select box and the action slots, plus the painted word range. Every value
// reads the board's feature theme; the row owns no colour of its own.

/** The row container: no background wash, only a selection bar on the plate. */
export const Entry = styled.div<{ $selected?: boolean }>`
	width: 100%;
	position: relative;
	/* Rows carry NO background wash: the comparison is shown by ribbons and
	   word marks only. A tinted rectangle behind half the code is noise. */
	${(p) => (p.$selected === true ? `box-shadow: inset 3px 0 0 ${p.theme.text};` : "")}
`;

/** The code line: mono text sized by the board's row height. */
export const Line = styled.div<{ $rubber: boolean; $rowHeight: number; $mirrored: boolean; $indent: number }>`
	display: flex;
	width: 100%;
	min-width: ${(p) => (p.$rubber ? "0" : "max-content")};
	overflow: ${(p) => (p.$rubber ? "hidden" : "visible")};
	white-space: pre;
	tab-size: 2;
	font-family: ${(p) => p.theme.mono};
	font-size: 12px;
	line-height: ${(p) => p.$rowHeight}px;
	padding-left: ${(p) => p.$indent * 16}px;
`;

/** The number gutter: sticky so it stays visible on horizontal scroll. */
export const Plate = styled.span<{ $mirrored: boolean }>`
	position: sticky;
	left: ${(p) => (p.$mirrored ? "auto" : 0)};
	right: ${(p) => (p.$mirrored ? 0 : "auto")};
	flex: 0 0 44px;
	padding: 0 8px;
	text-align: right;
	order: ${(p) => (p.$mirrored ? 2 : 0)};
	background: ${(p) => p.theme.panel};
	color: ${(p) => p.theme.faint};
	z-index: 2;
	border-right: ${(p) => (p.$mirrored ? "0" : `1px solid ${p.theme.edge}`)};
	border-left: ${(p) => (p.$mirrored ? `1px solid ${p.theme.edge}` : "0")};
`;

/** The code text: the flexible middle of a line, heavier for group headers. */
export const Text = styled.span<{ $rubber: boolean; $header?: boolean }>`
	display: inline-block;
	position: relative;
	flex: 1 1 auto;
	min-width: 0;
	padding: 0 8px;
	font-weight: ${(p) => (p.$header === true ? 600 : 400)};
	text-shadow: ${(p) => p.theme.shadow ?? "0 1px 2px rgba(0,0,0,0.9)"};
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
export const CounterBadge = styled.span`
	position: absolute;
	left: 0;
	top: 0;
	transform: translate(-50%, -50%);
	z-index: 3;
	padding: 0 3px;
	border: 1px solid ${(p) => p.theme.edge};
	border-radius: 3px;
	background: ${(p) => p.theme.panel};
	color: ${(p) => p.theme.text};
	font: 600 9.5px/11px ${(p) => p.theme.mono};
	white-space: nowrap;
`;

/** The explanation note under a row, indented to clear the number gutter. */
export const Explanation = styled.div<{ $ink?: string }>`
	padding: 0 8px 2px 52px;
	font: italic 10.5px/14px ${(p) => p.theme.mono};
	color: ${(p) => p.$ink ?? p.theme.dim};
	white-space: pre-wrap;
	word-break: break-word;
`;

/* The selection checkbox: a small square on the left of the plate (the merge
   "stage" cue). Clicking it toggles the row in the controller's selection; it
   carries data-action so the board never also reads it as a row click. */
export const SelectBox = styled.button<{ $on?: boolean }>`
	position: absolute;
	top: 2px;
	left: 2px;
	width: 13px;
	height: 13px;
	padding: 0;
	border: 1px solid ${(p) => (p.$on === true ? p.theme.text : p.theme.edge)};
	border-radius: 3px;
	background: ${(p) => (p.$on === true ? p.theme.text : "transparent")};
	color: ${(p) => p.theme.paper};
	font: 9px/1 ${(p) => p.theme.mono};
	cursor: pointer;
	z-index: 3;
`;

/** The action slot above the plate: lives in the gutter so it never covers code. */
export const Above = styled.div<{ $mirrored: boolean }>`
	position: absolute;
	top: 0;
	/* The action lives in the NUMBER GUTTER of its own row — it never covers
	   code, neither its own line nor the neighbour's. */
	left: ${(p) => (p.$mirrored ? "auto" : "2px")};
	right: ${(p) => (p.$mirrored ? "2px" : "auto")};
	z-index: 4;
	display: inline-flex;
	gap: 2px;
`;

/** The action slot inside the line: pinned to the right edge, vertically centred. */
export const InsideEnd = styled.span`
	position: absolute;
	top: 0;
	right: 0;
	display: inline-flex;
	align-items: center;
	gap: 2px;
	height: 100%;
	padding: 0 2px;
	z-index: 3;
`;

/** A painted word range: a highlighted span, underlined and optionally outlined. */
export const Paint = styled.span<{ $strong?: boolean; $paint?: string }>`
	background: ${(p) => p.$paint ?? p.theme.paint ?? "transparent"};
	border-radius: 2px;
	text-decoration: underline;
	box-decoration-break: clone;
	text-shadow: ${(p) => p.theme.shadow ?? "0 1px 2px rgba(0,0,0,0.9)"};
	${(p) => (p.$strong === true ? "outline: 1px solid currentColor;" : "")}
`;
