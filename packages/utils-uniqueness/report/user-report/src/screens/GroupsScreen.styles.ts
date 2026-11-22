import styled from "styled-components";

// Style blocks for the group browser in `GroupsScreen.tsx`. They read the
// report's local `theme`, not the `@md` contract (the overview is a standalone
// page; it migrates in a later phase). Fixed sizes left are the screen's own
// geometry — a 260px list floor, a 220px member scroll cap — not theme rhythm.

// The two-pane layout: group list on the left, the selected group's pairs on the
// right, collapsing to one column under 1000px.
export const Layout = styled.div`
	display: grid;
	grid-template-columns: minmax(260px, 340px) minmax(0, 1fr);
	gap: ${(p) => p.theme.space(3)};
	align-items: start;
	@media (max-width: 1000px) { grid-template-columns: minmax(0, 1fr); }
`;

// One group row; bordered and panel-alt when it is the selected group.
export const GroupRow = styled.a`
	display: flex;
	flex-direction: column;
	gap: 2px;
	padding: 7px 10px;
	border-radius: ${(p) => p.theme.radius.sm};
	border: 1px solid ${(p) => (p.$active ? p.theme.color.borderStrong : "transparent")};
	background: ${(p) => (p.$active ? p.theme.color.panelAlt : "transparent")};
	&:hover { background: ${(p) => p.theme.color.panelAlt}; text-decoration: none; }
`;

// A group's name and badges on one baseline.
export const GroupTitle = styled.div`
	display: flex;
	align-items: baseline;
	gap: 6px;
	font-size: 13px;
	color: ${(p) => p.theme.color.text};
	min-width: 0;
`;

// One member row inside a group; the left border takes the accent when focused.
export const MemberRow = styled.a`
	display: flex;
	gap: 8px;
	align-items: baseline;
	padding: 3px 6px;
	font-size: 12.5px;
	color: ${(p) => (p.$active ? p.theme.color.text : p.theme.color.textDim)};
	background: ${(p) => (p.$active ? p.theme.color.panelAlt : "transparent")};
	border-radius: ${(p) => p.theme.radius.sm};
	border-left: 2px solid ${(p) => (p.$active ? p.theme.color.accent : "transparent")};
	&:hover { background: ${(p) => p.theme.color.panelAlt}; text-decoration: none; }
`;

// A single-line, ellipsised member name that takes the spare width.
export const Ellipsis = styled.span`
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
	min-width: 0;
	flex: 1 1 auto;
`;
