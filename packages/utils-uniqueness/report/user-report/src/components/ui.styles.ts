import styled from "styled-components";

// The style blocks for the small vocabulary every screen shares (see `ui.tsx`
// for the components built on them). Kept apart so `ui.tsx` is markup only.
//
// These read the report's LOCAL `theme` (../theme), not the `@md` style contract
// — the overview is a standalone page shipped with the tool, and it is migrated
// to the library contract in a later phase. Each value below says what it paints
// and why the value is what it is, so the block is legible until then.

// A section surface: the lifted page panel, one accent stripe on the left when a
// caller passes `$accent` (used to mark the finding under inspection).
export const Panel = styled.section`
	background: ${(p) => p.theme.color.panel};
	border: 1px solid ${(p) => p.theme.color.border};
	border-radius: ${(p) => p.theme.radius.md};
	padding: ${(p) => p.theme.space(4)};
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
	gap: ${(p) => p.theme.space(3)};
	margin-bottom: ${(p) => p.theme.space(3)};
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
	color: ${(p) => p.theme.color.textFaint};
	font-size: 12px;
`;

// A path or fragment in monospace so it reads as code, not prose.
export const Mono = styled.code`
	font-family: ${(p) => p.theme.font.mono};
	font-size: 12.5px;
	overflow-wrap: anywhere;
	color: ${(p) => p.theme.color.text};
`;

// The pill behind a badge: a tinted background and border derived from the
// badge's own `$color`, so one base style serves every status without a variant.
export const BadgeBox = styled.span`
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
	color: ${(p) => p.$color ?? p.theme.color.textDim};
	background: ${(p) => (p.$color ? `${p.$color}1f` : `${p.theme.color.border}88`)};
	border: 1px solid ${(p) => (p.$color ? `${p.$color}55` : p.theme.color.border)};
`;

// The filter input: full width, panel-alt fill, and the focus ring read from the
// theme so it matches every other focusable control on the page.
export const SearchInput = styled.input`
	width: 100%;
	background: ${(p) => p.theme.color.panelAlt};
	border: 1px solid ${(p) => p.theme.color.border};
	border-radius: ${(p) => p.theme.radius.sm};
	color: ${(p) => p.theme.color.text};
	padding: 8px 11px;
	font-size: 13px;
	outline: none;
	&:focus { border-color: ${(p) => p.theme.color.borderStrong}; }
	&::placeholder { color: ${(p) => p.theme.color.textFaint}; }
`;

// The stat strip: as many equal cells as fit, so the summary reflows on narrow
// screens instead of overflowing.
export const StatGrid = styled.div`
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(112px, 1fr));
	gap: ${(p) => p.theme.space(2)};
`;

// One stat cell: a panel-alt tile so a number reads as its own surface.
export const StatCell = styled.div`
	background: ${(p) => p.theme.color.panelAlt};
	border: 1px solid ${(p) => p.theme.color.border};
	border-radius: ${(p) => p.theme.radius.sm};
	padding: 10px 12px;
`;

// A vertical stack with the page's standard gap — the common screen layout.
export const Stack = styled.div`
	display: flex;
	flex-direction: column;
	gap: ${(p) => p.theme.space(3)};
	min-width: 0;
`;

// A horizontal row of badges/labels on one baseline, wrapping when it narrows.
export const Row = styled.div`
	display: flex;
	align-items: baseline;
	flex-wrap: wrap;
	gap: ${(p) => p.theme.space(2)};
	min-width: 0;
`;
