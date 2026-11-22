import styled from "styled-components";

// Style blocks for the folder tree in `FoldersScreen.tsx`. They read the
// report's local `theme`, not the `@md` contract (the overview is a standalone
// page; it migrates in a later phase). Fixed sizes left are the tree's own
// geometry — a 14px indent step, a 260px column floor — not theme rhythm.

// The two-pane layout: a bounded folder list on the left, the selected folder's
// findings on the right, collapsing to one column under 1000px.
export const Layout = styled.div`
	display: grid;
	grid-template-columns: minmax(260px, 380px) minmax(0, 1fr);
	gap: ${(p) => p.theme.space(3)};
	align-items: start;
	@media (max-width: 1000px) { grid-template-columns: minmax(0, 1fr); }
`;

// One row in the folder tree; indented by depth and highlighted when selected.
export const Node = styled.a`
	display: block;
	padding: 3px 6px 3px ${(p) => `${8 + p.$depth * 14}px`};
	border-radius: ${(p) => p.theme.radius.sm};
	font-size: 13px;
	background: ${(p) => (p.$active ? p.theme.color.panelAlt : "transparent")};
	border: 1px solid ${(p) => (p.$active ? p.theme.color.borderStrong : "transparent")};
	&:hover { background: ${(p) => p.theme.color.panelAlt}; text-decoration: none; }
`;

// A node's name and count badges on one baseline.
export const NodeHead = styled.div`
	display: flex;
	align-items: baseline;
	gap: 6px;
	min-width: 0;
`;

// A folder name in monospace so a path reads as a path.
export const Name = styled.span`
	font-family: ${(p) => p.theme.font.mono};
	font-size: 12px;
	overflow-wrap: anywhere;
`;

// The wrapped strip of per-kind count badges beside a folder name.
export const Counts = styled.span`
	display: flex;
	gap: 4px;
	flex-wrap: wrap;
`;

// One finding row in the selected folder's list; the left border takes the
// finding's colour when it is the focused one.
export const FindingLink = styled.a`
	display: block;
	padding: 4px 6px;
	font-size: 12.5px;
	color: ${(p) => (p.$active ? p.theme.color.text : p.theme.color.textDim)};
	background: ${(p) => (p.$active ? p.theme.color.panelAlt : "transparent")};
	border-left: 2px solid ${(p) => (p.$active ? p.$color : "transparent")};
	&:hover { background: ${(p) => p.theme.color.panelAlt}; text-decoration: none; }
`;
