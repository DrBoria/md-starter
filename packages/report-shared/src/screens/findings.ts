import styled from "styled-components";
import type { DefaultTheme } from "styled-components";

// Style blocks for the flat findings table in `FindingsScreen.tsx`. Every value
// reads the nearest `@md` contract zone theme the report root installs — the
// chrome inks via the zone's `colors.status` map (edge/dim/faint), surfaces via
// `colors.*`, radius via `border.radius`, the code ink via `font.family.text`.
// Fixed px left are the table's own column rhythm, not theme values.

type Themed = { theme: DefaultTheme };
const edge = (p: Themed): string => p.theme.colors.status?.edge?.background ?? p.theme.colors.highlighted;
const dim = (p: Themed): string => p.theme.colors.status?.dim?.content ?? p.theme.colors.sectionContent;
const faint = (p: Themed): string => p.theme.colors.status?.faint?.content ?? p.theme.colors.sectionContent;
const accent = (p: Themed): string => p.theme.colors.status?.accent?.content ?? p.theme.colors.highlighted;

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
	border-bottom: ${(p) => p.theme.border.size} dashed ${edge};
	font-size: 12.5px;
	min-width: 920px;
`;

// The header row: same grid as a row, sticky to the top of the panel and in a
// fainter, uppercased tone so it reads as a legend rather than data.
export const Head = styled(Grid)`
	font-size: 11px;
	text-transform: uppercase;
	letter-spacing: 0.6px;
	color: ${faint};
	border-bottom: ${(p) => p.theme.border.size} solid ${edge};
	position: sticky;
	top: 0;
	background: ${(p) => p.theme.colors.section};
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
export const Chip = styled.button<{ $active?: boolean; $color?: string }>`
	font-size: 12px;
	padding: 3px 9px;
	border-radius: 999px;
	cursor: pointer;
	color: ${(p) => (p.$active ? p.theme.colors.sectionContent : dim(p))};
	background: ${(p) => (p.$active ? `${p.$color ?? accent(p)}33` : "transparent")};
	border: ${(p) => p.theme.border.size} solid ${(p) => (p.$active ? (p.$color ?? accent(p)) : edge(p))};
	&:hover {
		color: ${(p) => p.theme.colors.sectionContent};
	}
`;

// A fixed-width caption in front of a control so the toolbar rows line up.
export const Label = styled.span`
	font-size: 11.5px;
	color: ${dim};
	min-width: 74px;
`;

// A signal-floor range slider; its accent colour is the signal's colour.
export const Slider = styled.input<{ $color?: string }>`
	width: 104px;
	accent-color: ${(p) => p.$color};
`;

// The numeric readout beside a slider; dims when the floor is zero (no filter).
export const Value = styled.span<{ $on?: boolean; $color?: string }>`
	font-family: ${(p) => p.theme.font.family.text};
	font-size: 11.5px;
	color: ${(p) => (p.$on ? p.$color : faint(p))};
	min-width: 30px;
`;

// The sort dropdown.
export const Select = styled.select`
	background: ${(p) => p.theme.colors.overlay};
	color: ${(p) => p.theme.colors.sectionContent};
	border: ${(p) => p.theme.border.size} solid ${edge};
	border-radius: ${(p) => p.theme.border.radius};
	font-size: 12px;
	padding: 3px 6px;
`;

// The reset-filters button, shown only when a filter differs from the default.
export const Reset = styled.button`
	font-size: 12px;
	padding: 3px 10px;
	border-radius: 999px;
	cursor: pointer;
	color: ${dim};
	background: transparent;
	border: ${(p) => p.theme.border.size} dashed ${edge};
`;
