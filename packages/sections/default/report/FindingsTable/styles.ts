import styled from "styled-components";
import type { DefaultTheme } from "styled-components";

// Style blocks for the flat findings table. Every value
// reads the nearest `@md` contract zone theme the report root installs — the
// chrome inks via the zone's `colors.status` map (edge/dim/faint), surfaces via
// `colors.*`, radius via `border.radius`, the code ink via `font.family.text`.
// Geometry is a `calc()` over the zone's rhythm (README §1): a column is a count
// of `betweenElements` steps, an inset is `elementContent` (or half of it, or
// `elementContent - border.size`), and a type size comes from `font.sizes`.

type Themed = { theme: DefaultTheme };
const edge = (p: Themed): string => p.theme.colors.status?.edge?.background ?? p.theme.colors.highlighted;
const dim = (p: Themed): string => p.theme.colors.status?.dim?.content ?? p.theme.colors.sectionContent;
const faint = (p: Themed): string => p.theme.colors.status?.faint?.content ?? p.theme.colors.sectionContent;
const accent = (p: Themed): string => p.theme.colors.status?.accent?.content ?? p.theme.colors.highlighted;

// Horizontal scroll container so a wide table never breaks the panel.
export const TableScroll = styled.div`
	overflow-x: auto;
`;

// One row's column grid: kind, local, canonical, confidence, signals, diff.
export const TableGrid = styled.div`
	display: grid;
	grid-template-columns:
		calc(${(p) => p.theme.offsets.betweenElements} * 11)
		minmax(calc(${(p) => p.theme.offsets.betweenElements} * 11 + ${(p) => p.theme.offsets.elementContent}), 1fr)
		minmax(0, 1.3fr)
		calc(${(p) => p.theme.offsets.betweenElements} * 7)
		minmax(calc(${(p) => p.theme.offsets.betweenElements} * 12 + ${(p) => p.theme.border.radius}), 0.9fr)
		calc(${(p) => p.theme.offsets.betweenElements} * 7 + ${(p) => p.theme.offsets.elementContent});
	gap: ${(p) => p.theme.offsets.elementContent};
	align-items: baseline;
	padding: calc(${(p) => p.theme.offsets.elementContent} - ${(p) => p.theme.border.size})
		calc(${(p) => p.theme.offsets.elementContent} / 2);
	border-bottom: ${(p) => p.theme.border.size} dashed ${edge};
	font-size: ${(p) => p.theme.font.sizes.regular};

	/* Wide enough that the six columns never squeeze the canonical side. */
	min-width: calc(${(p) => p.theme.offsets.betweenElements} * 76 + ${(p) => p.theme.offsets.elementContent});
`;

// The header row: same grid as a row, sticky to the top of the panel and in a
// fainter, uppercased tone so it reads as a legend rather than data.
export const TableHead = styled(TableGrid)`
	font-size: calc(${(p) => p.theme.font.sizes.small} - ${(p) => p.theme.border.size});
	text-transform: uppercase;
	letter-spacing: calc(${(p) => p.theme.font.spacing} * 3);
	color: ${faint};
	border-bottom: ${(p) => p.theme.border.size} solid ${edge};
	position: sticky;
	top: 0;
	background: ${(p) => p.theme.colors.section};
	/* One layer over the rows it covers; the contract's own naming, no bare 1. */
	z-index: ${(p) => p.theme.zIndex.content + 1};
`;

// One cell: shrinks cleanly and wraps long paths.
export const TableCell = styled.div`
	min-width: 0;
	overflow-wrap: anywhere;
`;

// The filter stack under the search box.
export const Toolbar = styled.div`
	display: flex;
	flex-direction: column;
	gap: ${(p) => p.theme.offsets.elementContent};
	margin: calc(${(p) => p.theme.offsets.elementContent} + ${(p) => p.theme.border.size} * 2) 0
		calc(${(p) => p.theme.offsets.elementContent} / 2);
`;

// One filter line (label + controls), wrapping on narrow screens.
export const FilterRow = styled.div`
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: ${(p) => p.theme.offsets.elementContent};
`;

// The ink of one status key of the nearest zone — the screen's own shorthand.
const ink = (p: Themed, status?: string): string => p.theme.colors.status?.[status ?? ""]?.content ?? accent(p);

// A toggle chip (kind filter, etc.); the active one is tinted with its tone.
export const FilterChip = styled.button<{ $active?: boolean; $status?: string }>`
	font-size: ${(p) => p.theme.font.sizes.small};
	padding: calc(${(p) => p.theme.border.size} * 3)
		calc(${(p) => p.theme.offsets.elementContent} + ${(p) => p.theme.border.size});
	border-radius: 999px;
	cursor: pointer;
	color: ${(p) => (p.$active ? p.theme.colors.sectionContent : dim(p))};
	background: ${(p) => (p.$active ? `${ink(p, p.$status)}33` : "transparent")};
	border: ${(p) => p.theme.border.size} solid ${(p) => (p.$active ? ink(p, p.$status) : edge(p))};

	&:hover {
		color: ${(p) => p.theme.colors.sectionContent};
	}
`;

// A fixed-width caption in front of a control so the toolbar rows line up. A
// signal's own label takes the signal's ink and drops the fixed width, so the
// four floor controls read as one row of their own colours.
export const FilterLabel = styled.span<{ $status?: string }>`
	font-size: calc(${(p) => p.theme.font.sizes.small} - ${(p) => p.theme.border.size} / 2);
	color: ${(p) => (p.$status ? ink(p, p.$status) : dim(p))};
	min-width: ${(p) =>
		p.$status ? "0" : `calc(${p.theme.offsets.betweenElements} * 6 + ${p.theme.border.size} * 2)`};
`;

// A signal-floor range slider; its accent colour is the signal's colour.
export const FilterSlider = styled.input<{ $status?: string }>`
	width: calc(${(p) => p.theme.offsets.betweenElements} * 8 + ${(p) => p.theme.offsets.elementContent});
	accent-color: ${(p) => ink(p, p.$status)};
`;

// The numeric readout beside a slider; dims when the floor is zero (no filter).
export const FilterValue = styled.span<{ $on?: boolean; $status?: string }>`
	font-family: ${(p) => p.theme.font.family.text};
	font-size: calc(${(p) => p.theme.font.sizes.small} - ${(p) => p.theme.border.size} / 2);
	color: ${(p) => (p.$on ? ink(p, p.$status) : faint(p))};
	min-width: calc(${(p) => p.theme.offsets.elementContent} * 3 + ${(p) => p.theme.border.radius});
`;

// The sort dropdown.
export const SortSelect = styled.select`
	background: ${(p) => p.theme.colors.overlay};
	color: ${(p) => p.theme.colors.sectionContent};
	border: ${(p) => p.theme.border.size} solid ${edge};
	border-radius: ${(p) => p.theme.border.radius};
	font-size: ${(p) => p.theme.font.sizes.small};
	padding: calc(${(p) => p.theme.border.size} * 3)
		calc(${(p) => p.theme.offsets.elementContent} - ${(p) => p.theme.border.size} * 2);
`;

// The reset-filters button, shown only when a filter differs from the default.
export const FilterReset = styled.button`
	font-size: ${(p) => p.theme.font.sizes.small};
	padding: calc(${(p) => p.theme.border.size} * 3)
		calc(${(p) => p.theme.offsets.elementContent} + ${(p) => p.theme.border.size} * 2);
	border-radius: 999px;
	cursor: pointer;
	color: ${dim};
	background: transparent;
	border: ${(p) => p.theme.border.size} dashed ${edge};
`;

// The sentence beside the title — a count and a hint — in the zone's faint
// chrome ink, one type step down from the heading it annotates.
export const Note = styled.span`
	color: ${faint};
	font-size: ${(p) => p.theme.font.sizes.small};
`;

// Where a row's two sides are: the mono face one hairline step under the row's
// own size, in the faint chrome ink (a path is a footnote to the names).
export const LocationNote = styled.div`
	font-family: ${(p) => p.theme.font.family.text};
	font-size: calc(${(p) => p.theme.font.sizes.small} - ${(p) => p.theme.border.size} / 2);
	color: ${faint};
	overflow-wrap: anywhere;
`;

// A cell with nothing to say: the faint chrome ink, no mono face of its own.
export const Blank = styled.span`
	color: ${faint};
`;

// The way into a row's pair: the page's link ink, no underline.
export const TableLink = styled.a`
	color: ${accent};
	text-decoration: none;
`;
