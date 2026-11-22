import styled from "styled-components";

// Style blocks for the flat findings table in `FindingsScreen.tsx`. They read the
// report's local `theme`, not the `@md` contract (the overview is a standalone
// page; it migrates in a later phase). Fixed sizes left are the table's own
// column rhythm — a 132px kind column, a 920px minimum width — not theme values.

// Horizontal scroll container so a wide table never breaks the panel.
export const Table = styled.div`
	overflow-x: auto;
`;

// One row's column grid: kind, local, canonical, confidence, signals, diff.
export const Grid = styled.div`
	display: grid;
	grid-template-columns: 132px minmax(140px, 1fr) minmax(0, 1.3fr) 84px minmax(150px, 0.9fr) 92px;
	gap: 8px;
	align-items: baseline;
	padding: 7px 4px;
	border-bottom: 1px dashed ${(p) => p.theme.color.border};
	font-size: 12.5px;
	min-width: 920px;
`;

// The header row: same grid as a row, sticky to the top of the panel and in a
// fainter, uppercased tone so it reads as a legend rather than data.
export const Head = styled(Grid)`
	font-size: 11px;
	text-transform: uppercase;
	letter-spacing: 0.6px;
	color: ${(p) => p.theme.color.textFaint};
	border-bottom: 1px solid ${(p) => p.theme.color.border};
	position: sticky;
	top: 0;
	background: ${(p) => p.theme.color.panel};
	z-index: 1;
`;

// One cell: shrinks cleanly and wraps long paths.
export const Cell = styled.div`
	min-width: 0;
	overflow-wrap: anywhere;
`;

// The filter stack under the search box.
export const Toolbar = styled.div`
	display: flex;
	flex-direction: column;
	gap: 8px;
	margin: 10px 0 4px;
`;

// One filter line (label + controls), wrapping on narrow screens.
export const Row = styled.div`
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 8px;
`;

// A toggle chip (kind filter, etc.); the active one is tinted with its colour.
export const Chip = styled.button`
	font-size: 12px;
	padding: 3px 9px;
	border-radius: 999px;
	cursor: pointer;
	color: ${(p) => (p.$active ? p.theme.color.text : p.theme.color.textDim)};
	background: ${(p) => (p.$active ? `${p.$color ?? p.theme.color.accent}33` : "transparent")};
	border: 1px solid ${(p) => (p.$active ? p.$color ?? p.theme.color.accent : p.theme.color.border)};
	&:hover { color: ${(p) => p.theme.color.text}; }
`;

// A fixed-width caption in front of a control so the toolbar rows line up.
export const Label = styled.span`
	font-size: 11.5px;
	color: ${(p) => p.theme.color.textDim};
	min-width: 74px;
`;

// A signal-floor range slider; its accent colour is the signal's colour.
export const Slider = styled.input`
	width: 104px;
	accent-color: ${(p) => p.$color};
`;

// The numeric readout beside a slider; dims when the floor is zero (no filter).
export const Value = styled.span`
	font-family: ${(p) => p.theme.font.mono};
	font-size: 11.5px;
	color: ${(p) => (p.$on ? p.$color : p.theme.color.textFaint)};
	min-width: 30px;
`;

// The sort dropdown.
export const Select = styled.select`
	background: ${(p) => p.theme.color.panelAlt};
	color: ${(p) => p.theme.color.text};
	border: 1px solid ${(p) => p.theme.color.border};
	border-radius: ${(p) => p.theme.radius.sm};
	font-size: 12px;
	padding: 3px 6px;
`;

// The reset-filters button, shown only when a filter differs from the default.
export const Reset = styled.button`
	font-size: 12px;
	padding: 3px 10px;
	border-radius: 999px;
	cursor: pointer;
	color: ${(p) => p.theme.color.textDim};
	background: transparent;
	border: 1px dashed ${(p) => p.theme.color.border};
`;
