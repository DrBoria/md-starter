import styled from "styled-components";

// Style blocks for the report frame in `Shell.tsx`. They read the nearest `@md`
// contract zone theme, not a local palette. Fixed sizes left are the frame's own
// structure — an 18px page title, a 10px legend swatch — not theme rhythm.

// The page frame: centred, but free to use the full width a diff needs. The top
// breathing room is `section + elementContent / 2` (20px), the bottom one four
// sections (64px) — derived from the offsets rather than a new number.
export const Frame = styled.div`
	max-width: none;
	margin: 0 auto;
	padding: calc(${(p) => p.theme.offsets.section} + ${(p) => p.theme.offsets.elementContent} / 2)
		${(p) => p.theme.offsets.section} calc(${(p) => p.theme.offsets.section} * 4);
`;

// The header line: repo name, version badge and the run summary on one baseline.
export const Head = styled.header`
	display: flex;
	flex-wrap: wrap;
	align-items: baseline;
	gap: ${(p) => p.theme.offsets.betweenElements};
	padding-bottom: ${(p) => p.theme.offsets.betweenElements};
	border-bottom: ${(p) => p.theme.border.size} solid
		${(p) => p.theme.colors.status?.edge?.background ?? p.theme.colors.highlighted};
	margin-bottom: ${(p) => p.theme.offsets.section};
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
	margin-bottom: ${(p) => p.theme.offsets.section};
`;

// One tab; the active one gets the overlay fill and a border so it reads as the
// current page rather than a link.
export const TabLink = styled.a<{ $active?: boolean }>`
	padding: 6px 12px;
	border-radius: ${(p) => p.theme.border.radius};
	font-size: 13px;
	font-weight: 600;
	color: ${(p) =>
		p.$active ? p.theme.colors.sectionContent : (p.theme.colors.status?.dim?.content ?? p.theme.colors.sectionContent)};
	background: ${(p) => (p.$active ? p.theme.colors.overlay : "transparent")};
	border: ${(p) => p.theme.border.size} solid ${(p) => (p.$active ? p.theme.colors.highlighted : "transparent")};

	&:hover {
		text-decoration: none;
		color: ${(p) => p.theme.colors.sectionContent};
	}
`;

// The colour legend under the content, separated by a dashed rule.
export const Legend = styled.div`
	display: flex;
	flex-wrap: wrap;
	gap: ${(p) => p.theme.offsets.betweenElements};
	margin-top: ${(p) => p.theme.offsets.betweenElements};
	padding-top: ${(p) => p.theme.offsets.betweenElements};
	border-top: ${(p) => p.theme.border.size} dashed
		${(p) => p.theme.colors.status?.edge?.background ?? p.theme.colors.highlighted};
	font-size: 12px;
	color: ${(p) => p.theme.colors.status?.faint?.content ?? p.theme.colors.sectionContent};
`;

// A legend colour chip; its colour is the signal colour passed in `$color`.
export const Swatch = styled.span<{ $color?: string }>`
	display: inline-block;
	width: 10px;
	height: 10px;
	border-radius: 2px;
	background: ${(p) => p.$color};
	margin-right: 5px;
	vertical-align: baseline;
`;
