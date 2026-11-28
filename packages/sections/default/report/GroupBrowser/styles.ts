import { MonoText } from "@md-code/components/mono-text";
import styled from "styled-components";
import type { DefaultTheme } from "styled-components";

// Style blocks for the group browser in `GroupsScreen.tsx`. Every value reads the
// nearest `@md` contract zone theme the report root installs: the layout is the
// zone's own sidebar width, the rest is a `calc()` over the theme's rhythm
// (README §1: a variable is a meaning or an equation, never a copied value).

type Themed = { theme: DefaultTheme };
const dim = (p: Themed): string => p.theme.colors.status?.dim?.content ?? p.theme.colors.sectionContent;
const accent = (p: Themed): string => p.theme.colors.status?.accent?.content ?? p.theme.colors.highlighted;

// The two-pane layout: group list on the left (bounded by the zone's sidebar
// width), the selected group's pairs on the right. No breakpoint: both panes
// shrink with the panel instead of stacking (README §1.3 — media queries live in
// the theme provider only).
export const Layout = styled.div`
	display: grid;
	grid-template-columns: minmax(0, ${(p) => p.theme.elements.sidebar.width}) minmax(0, 1fr);
	gap: ${(p) => p.theme.offsets.betweenElements};
	align-items: start;
`;

// One group row; bordered and overlay when it is the selected group.
export const GroupRow = styled.a<{ $active?: boolean }>`
	display: flex;
	flex-direction: column;
	gap: calc(${(p) => p.theme.border.size} * 2);
	padding: calc(${(p) => p.theme.offsets.elementContent} - ${(p) => p.theme.border.size})
		calc(${(p) => p.theme.offsets.elementContent} + ${(p) => p.theme.border.size} * 2);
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
	gap: calc(${(p) => p.theme.offsets.elementContent} - ${(p) => p.theme.border.size} * 2);
	font-size: calc(${(p) => p.theme.font.sizes.regular} + ${(p) => p.theme.border.size} / 2);
	color: ${(p) => p.theme.colors.sectionContent};
	min-width: 0;
`;

// One member row inside a group; the left border takes the accent when focused.
export const MemberRow = styled.a<{ $active?: boolean }>`
	display: flex;
	gap: ${(p) => p.theme.offsets.elementContent};
	align-items: baseline;
	padding: calc(${(p) => p.theme.border.size} * 3)
		calc(${(p) => p.theme.offsets.elementContent} - ${(p) => p.theme.border.size} * 2);
	font-size: ${(p) => p.theme.font.sizes.regular};
	color: ${(p) => (p.$active ? p.theme.colors.sectionContent : dim(p))};
	background: ${(p) => (p.$active ? p.theme.colors.overlay : "transparent")};
	border-radius: ${(p) => p.theme.border.radius};
	border-left: calc(${(p) => p.theme.border.size} * 2) solid ${(p) => (p.$active ? accent(p) : "transparent")};

	&:hover {
		background: ${(p) => p.theme.colors.overlay};
		text-decoration: none;
	}
`;

// A member's place in the code: the mono face, one hairline step under the row.
export const MemberPath = styled(MonoText)`
	font-size: calc(${(p) => p.theme.font.sizes.small} - ${(p) => p.theme.border.size});
	color: inherit;
`;

// A single-line, ellipsised member name that takes the spare width.
export const Ellipsis = styled.span`
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
	min-width: 0;
	flex: 1 1 auto;
`;

// A group's member list: bounded, so a group of two hundred never pushes the
// diff below the fold.
export const MemberScroll = styled.div`
	max-height: calc(${(p) => p.theme.offsets.section} * 14);
	overflow: auto;
`;

// The "Fix." lead-in of a suggested action, in the zone's positive ink.
export const FixInk = styled.strong`
	color: ${(p) => p.theme.colors.status?.ok?.content ?? p.theme.colors.sectionContent};
`;
