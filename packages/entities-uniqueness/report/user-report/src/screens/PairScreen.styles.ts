import styled from "styled-components";
import type { DefaultTheme } from "styled-components";

// Style blocks for the pair browser in `PairScreen.tsx`. Every value reads the
// nearest `@md` contract zone theme the report root installs. Fixed px left are
// this screen's own geometry, not theme rhythm.

type Themed = { theme: DefaultTheme };
const edge = (p: Themed): string => p.theme.colors.status?.edge?.background ?? p.theme.colors.highlighted;
const dim = (p: Themed): string => p.theme.colors.status?.dim?.content ?? p.theme.colors.sectionContent;

// The two-pane layout: the finding list on the left, the current diff on the
// right, collapsing to one column under 1000px.
export const Layout = styled.div`
	display: grid;
	grid-template-columns: minmax(240px, 320px) minmax(0, 1fr);
	gap: ${(p) => p.theme.offsets.betweenElements};
	align-items: start;
	@media (max-width: 1000px) {
		grid-template-columns: minmax(0, 1fr);
	}
`;

// The scrollable finding list under the filter box.
export const List = styled.div`
	max-height: 70vh;
	overflow: auto;
	margin-top: 8px;
	border-top: ${(p) => p.theme.border.size} solid ${edge};
`;

// One finding row; the left border takes the finding's colour when it is current.
export const Item = styled.a<{ $active?: boolean; $color?: string }>`
	display: block;
	padding: 5px 8px;
	border-radius: ${(p) => p.theme.border.radius};
	border-left: 3px solid ${(p) => (p.$active ? p.$color : "transparent")};
	background: ${(p) => (p.$active ? p.theme.colors.overlay : "transparent")};
	font-size: 12.5px;
	color: ${(p) => (p.$active ? p.theme.colors.sectionContent : dim(p))};
	&:hover {
		background: ${(p) => p.theme.colors.overlay};
		text-decoration: none;
	}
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
