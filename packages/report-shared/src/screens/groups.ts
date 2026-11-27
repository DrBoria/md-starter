import styled from "styled-components";
import type { DefaultTheme } from "styled-components";

// Style blocks for the group browser in `GroupsScreen.tsx`. Every value reads the
// nearest `@md` contract zone theme the report root installs. Fixed px left are
// the screen's own geometry, not theme rhythm.

type Themed = { theme: DefaultTheme };
const edge = (p: Themed): string => p.theme.colors.status?.edge?.background ?? p.theme.colors.highlighted;
const dim = (p: Themed): string => p.theme.colors.status?.dim?.content ?? p.theme.colors.sectionContent;
const accent = (p: Themed): string => p.theme.colors.status?.accent?.content ?? p.theme.colors.highlighted;

// The two-pane layout: group list on the left, the selected group's pairs on the
// right, collapsing to one column under 1000px.
export const Layout = styled.div`
	display: grid;
	grid-template-columns: minmax(260px, 340px) minmax(0, 1fr);
	gap: ${(p) => p.theme.offsets.betweenElements};
	align-items: start;
	@media (max-width: 1000px) {
		grid-template-columns: minmax(0, 1fr);
	}
`;

// One group row; bordered and overlay when it is the selected group.
export const GroupRow = styled.a<{ $active?: boolean }>`
	display: flex;
	flex-direction: column;
	gap: 2px;
	padding: 7px 10px;
	border-radius: ${(p) => p.theme.border.radius};
	border: ${(p) => p.theme.border.size} solid ${(p) => (p.$active ? p.theme.colors.highlighted : "transparent")};
	background: ${(p) => (p.$active ? p.theme.colors.overlay : "transparent")};
	&:hover {
		background: ${(p) => p.theme.colors.overlay};
		text-decoration: none;
	}
`;

// A group's name and badges on one baseline.
export const GroupTitle = styled.div`
	display: flex;
	align-items: baseline;
	gap: 6px;
	font-size: 13px;
	color: ${(p) => p.theme.colors.sectionContent};
	min-width: 0;
`;

// One member row inside a group; the left border takes the accent when focused.
export const MemberRow = styled.a<{ $active?: boolean }>`
	display: flex;
	gap: 8px;
	align-items: baseline;
	padding: 3px 6px;
	font-size: 12.5px;
	color: ${(p) => (p.$active ? p.theme.colors.sectionContent : dim(p))};
	background: ${(p) => (p.$active ? p.theme.colors.overlay : "transparent")};
	border-radius: ${(p) => p.theme.border.radius};
	border-left: 2px solid ${(p) => (p.$active ? accent(p) : "transparent")};
	&:hover {
		background: ${(p) => p.theme.colors.overlay};
		text-decoration: none;
	}
`;

// A single-line, ellipsised member name that takes the spare width.
export const Ellipsis = styled.span`
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
	min-width: 0;
	flex: 1 1 auto;
`;
