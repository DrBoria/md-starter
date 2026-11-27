import styled from "styled-components";

// The style blocks for the small vocabulary every report screen shares (see
// `ui.tsx` for the components built on them). Kept apart so `ui.tsx` is markup
// only.
//
// Every value reads the nearest `@md` contract zone theme (`colors.*`,
// `border.radius`, `offsets.*`, `font.family.text`) — no local palette keys, no
// re-export shim. The report root installs its palette as that zone theme, so
// these blocks paint the report exactly as before while naming contract facts:
//
//   panel → colors.section          panelAlt → colors.overlay
//   text  → colors.sectionContent   border   → colors.status.edge
//   dim   → colors.status.dim       faint    → colors.status.faint
//   radius.sm → border.radius       space(n) → offsets.*
//   font.mono → font.family.text (the zone's text role is monospace)

// A section surface: the lifted page panel, one accent stripe on the left when a
// caller passes `$accent` (used to mark the finding under inspection).
export const Panel = styled.section<{ $accent?: string }>`
	background: ${(p) => p.theme.colors.section};
	border: ${(p) => p.theme.border.size} solid
		${(p) => p.theme.colors.status?.edge?.background ?? p.theme.colors.highlighted};
	border-radius: ${(p) => p.theme.border.radius};
	padding: ${(p) => p.theme.offsets.section};
	min-width: 0;
	max-width: 100%;
	${(p) => (p.$accent ? `border-left: 3px solid ${p.$accent};` : "")}
`;

// The head of a panel: title, badges and a trailing control on one baseline,
// wrapping when the panel narrows.
export const PanelHead = styled.header`
	display: flex;
	align-items: baseline;
	flex-wrap: wrap;
	gap: ${(p) => p.theme.offsets.betweenElements};
	margin-bottom: ${(p) => p.theme.offsets.betweenElements};
	min-width: 0;
`;

// A panel heading; it takes the remaining width so a trailing control stays right.
export const Title = styled.h2`
	font-size: 15px;
	font-weight: 650;
	margin: 0;
	letter-spacing: 0.2px;
	flex: 1 1 auto;
	min-width: 0;
	overflow-wrap: anywhere;
`;

// Secondary text beside a title — a count or a hint — dimmer and smaller.
export const Subtle = styled.span`
	color: ${(p) => p.theme.colors.status?.faint?.content ?? p.theme.colors.sectionContent};
	font-size: 12px;
`;

// A path or fragment in monospace so it reads as code, not prose. The zone's
// `text` role is monospace, so `font.family.text` is the code ink here.
export const Mono = styled.code`
	font-family: ${(p) => p.theme.font.family.text};
	font-size: 12.5px;
	overflow-wrap: anywhere;
	color: ${(p) => p.theme.colors.sectionContent};
`;

// The pill behind a badge: a tinted background and border derived from the
// badge's own `$color`, so one base style serves every status without a variant.
export const BadgeBox = styled.span<{ $color?: string; $nowrap?: boolean }>`
	display: inline-flex;
	align-items: center;
	gap: 5px;
	padding: 2px 8px;
	border-radius: 999px;
	font-size: 11.5px;
	font-weight: 600;
	letter-spacing: 0.2px;
	white-space: ${(p) => (p.$nowrap ? "nowrap" : "normal")};
	max-width: 100%;
	color: ${(p) => p.$color ?? p.theme.colors.status?.dim?.content ?? p.theme.colors.sectionContent};
	background: ${(p) =>
		p.$color ? `${p.$color}1f` : `${p.theme.colors.status?.edge?.background ?? p.theme.colors.highlighted}88`};
	border: ${(p) => p.theme.border.size} solid
		${(p) => (p.$color ? `${p.$color}55` : (p.theme.colors.status?.edge?.background ?? p.theme.colors.highlighted))};
`;

// The filter input: full width, overlay fill, and the focus ring read from the
// theme so it matches every other focusable control on the page.
export const SearchInput = styled.input`
	width: 100%;
	background: ${(p) => p.theme.colors.overlay};
	border: ${(p) => p.theme.border.size} solid
		${(p) => p.theme.colors.status?.edge?.background ?? p.theme.colors.highlighted};
	border-radius: ${(p) => p.theme.border.radius};
	color: ${(p) => p.theme.colors.sectionContent};
	padding: 8px 11px;
	font-size: 13px;
	outline: none;

	&:focus {
		border-color: ${(p) => p.theme.colors.highlighted};
	}

	&::placeholder {
		color: ${(p) => p.theme.colors.status?.faint?.content ?? p.theme.colors.sectionContent};
	}
`;

// The stat strip: as many equal cells as fit, so the summary reflows on narrow
// screens instead of overflowing.
export const StatGrid = styled.div`
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(112px, 1fr));
	gap: ${(p) => p.theme.offsets.elementContent};
`;

// One stat cell: an overlay tile so a number reads as its own surface.
export const StatCell = styled.div`
	background: ${(p) => p.theme.colors.overlay};
	border: ${(p) => p.theme.border.size} solid
		${(p) => p.theme.colors.status?.edge?.background ?? p.theme.colors.highlighted};
	border-radius: ${(p) => p.theme.border.radius};
	padding: 10px 12px;
`;

// A vertical stack with the page's standard gap — the common screen layout.
export const Stack = styled.div`
	display: flex;
	flex-direction: column;
	gap: ${(p) => p.theme.offsets.betweenElements};
	min-width: 0;
`;

// A horizontal row of badges/labels on one baseline, wrapping when it narrows.
export const Row = styled.div`
	display: flex;
	align-items: baseline;
	flex-wrap: wrap;
	gap: ${(p) => p.theme.offsets.elementContent};
	min-width: 0;
`;

// A centred placeholder shown when a list or search has no rows to draw. The
// 28px vertical breathing room is `section + betweenElements`; the horizontal is
// one `elementContent`.
export const EmptyBox = styled.div`
	padding: calc(${(p) => p.theme.offsets.section} + ${(p) => p.theme.offsets.betweenElements})
		${(p) => p.theme.offsets.elementContent};
	text-align: center;
	color: ${(p) => p.theme.colors.status?.faint?.content ?? p.theme.colors.sectionContent};
	font-size: 13px;
`;

// The big number of a stat cell; `$color` overrides the section content ink.
export const StatValue = styled.div<{ $color?: string }>`
	font-size: 21px;
	font-weight: 700;
	color: ${(p) => p.$color ?? p.theme.colors.sectionContent};
	line-height: 1.2;
`;

// The uppercase caption under a stat number.
export const StatLabel = styled.div`
	font-size: 11px;
	color: ${(p) => p.theme.colors.status?.dim?.content ?? p.theme.colors.sectionContent};
	text-transform: uppercase;
	letter-spacing: 0.6px;
`;
