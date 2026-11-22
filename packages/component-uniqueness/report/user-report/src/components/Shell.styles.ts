import styled from "styled-components";

// Style blocks for the report frame in `Shell.tsx`. They read the report's local
// `theme`, not the `@md` contract (the overview is a standalone page; it
// migrates in a later phase). Fixed sizes left are the frame's own structure —
// an 18px page title, a 10px legend swatch — not theme rhythm.

// The page frame: centred, but free to use the full width a diff needs.
export const Frame = styled.div`
	max-width: none;
	margin: 0 auto;
	padding: ${(p) => p.theme.space(5)} ${(p) => p.theme.space(4)} 64px;
`;

// The header line: repo name, version badge and the run summary on one baseline.
export const Head = styled.header`
	display: flex;
	flex-wrap: wrap;
	align-items: baseline;
	gap: ${(p) => p.theme.space(3)};
	padding-bottom: ${(p) => p.theme.space(3)};
	border-bottom: 1px solid ${(p) => p.theme.color.border};
	margin-bottom: ${(p) => p.theme.space(4)};
`;

// The repository name as the page title.
export const Repo = styled.h1`
	font-size: 18px;
	margin: 0;
	letter-spacing: 0.2px;
`;

// The tab strip under the header.
export const Tabs = styled.nav`
	display: flex;
	flex-wrap: wrap;
	gap: 4px;
	margin-bottom: ${(p) => p.theme.space(4)};
`;

// One tab; the active one gets the panel-alt fill and a border so it reads as
// the current page rather than a link.
export const TabLink = styled.a`
	padding: 6px 12px;
	border-radius: ${(p) => p.theme.radius.sm};
	font-size: 13px;
	font-weight: 600;
	color: ${(p) => (p.$active ? p.theme.color.text : p.theme.color.textDim)};
	background: ${(p) => (p.$active ? p.theme.color.panelAlt : "transparent")};
	border: 1px solid ${(p) => (p.$active ? p.theme.color.borderStrong : "transparent")};
	&:hover { text-decoration: none; color: ${(p) => p.theme.color.text}; }
`;

// The colour legend under the content, separated by a dashed rule.
export const Legend = styled.div`
	display: flex;
	flex-wrap: wrap;
	gap: ${(p) => p.theme.space(3)};
	margin-top: ${(p) => p.theme.space(3)};
	padding-top: ${(p) => p.theme.space(3)};
	border-top: 1px dashed ${(p) => p.theme.color.border};
	font-size: 12px;
	color: ${(p) => p.theme.color.textFaint};
`;

// A legend colour chip; its colour is the signal colour passed in `$color`.
export const Swatch = styled.span`
	display: inline-block;
	width: 10px;
	height: 10px;
	border-radius: 2px;
	background: ${(p) => p.$color};
	margin-right: 5px;
	vertical-align: baseline;
`;
