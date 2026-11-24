import styled from "styled-components";

// Style blocks for the pair browser in `PairScreen.tsx`. They read the report's
// local `theme`, not the `@md` contract (the overview is a standalone page; it
// migrates in a later phase). Fixed sizes left are this screen's own geometry —
// a 240px list floor, a 70vh scroll cap — not theme rhythm.

// The two-pane layout: the finding list on the left, the current diff on the
// right, collapsing to one column under 1000px.
export const Layout = styled.div`
	display: grid;
	grid-template-columns: minmax(240px, 320px) minmax(0, 1fr);
	gap: ${(p) => p.theme.space(3)};
	align-items: start;
	@media (max-width: 1000px) { grid-template-columns: minmax(0, 1fr); }
`;

// The scrollable finding list under the filter box.
export const List = styled.div`
	max-height: 70vh;
	overflow: auto;
	margin-top: 8px;
	border-top: 1px solid ${(p) => p.theme.color.border};
`;

// One finding row; the left border takes the finding's colour when it is current.
export const Item = styled.a`
	display: block;
	padding: 5px 8px;
	border-radius: ${(p) => p.theme.radius.sm};
	border-left: 3px solid ${(p) => (p.$active ? p.$color : "transparent")};
	background: ${(p) => (p.$active ? p.theme.color.panelAlt : "transparent")};
	font-size: 12.5px;
	color: ${(p) => (p.$active ? p.theme.color.text : p.theme.color.textDim)};
	&:hover { background: ${(p) => p.theme.color.panelAlt}; text-decoration: none; }
`;

// A row's badge and names on one baseline.
export const ItemName = styled.div`
	display: flex;
	align-items: baseline;
	gap: 6px;
	min-width: 0;
`;

// A single-line, ellipsised name so a long path cannot push the row wider.
export const Ellipsis = styled.span`
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
	min-width: 0;
`;

// The prev/next/group link strip in the detail head.
export const Nav = styled.div`
	display: flex;
	gap: 10px;
	align-items: baseline;
	font-size: 12.5px;
`;

// THE MEMBER SWITCHER. A cross-file cluster is opened as representative ↔ member; the
// left column is pinned to the representative and this list swaps the RIGHT column
// through every other member. Each entry is a link (`#/pair?id=clusterPair:…:N`), so a
// chosen member is shareable.
export const Switcher = styled.div`
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 6px;
	margin: 4px 0 10px;
	padding: 8px;
	border: 1px solid ${(p) => p.theme.color.border};
	border-radius: ${(p) => p.theme.radius.sm};
	background: ${(p) => p.theme.color.panelAlt};
`;

export const SwitcherLabel = styled.span`
	font-size: 11px;
	text-transform: uppercase;
	letter-spacing: 0.6px;
	color: ${(p) => p.theme.color.textFaint};
`;

export const MemberTab = styled.a`
	display: inline-flex;
	align-items: baseline;
	gap: 6px;
	font-size: 12px;
	padding: 3px 8px;
	border-radius: 999px;
	border: 1px solid ${(p) => (p.$active ? p.theme.color.accent : p.theme.color.border)};
	background: ${(p) => (p.$active ? `${p.theme.color.accent}33` : "transparent")};
	color: ${(p) => (p.$active ? p.theme.color.text : p.theme.color.textDim)};
	&:hover { text-decoration: none; color: ${(p) => p.theme.color.text}; }
`;

export const MemberMeta = styled.span`
	font-family: ${(p) => p.theme.font.mono};
	font-size: 10.5px;
	color: ${(p) => p.theme.color.textFaint};
`;
