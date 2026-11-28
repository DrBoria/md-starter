import styled from "styled-components";

// Style blocks for the report frame: the page-level column every screen sits
// in. Every value reads the nearest `@md` contract zone theme the report root
// installs — the page's own rhythm, its surface and nothing else.

/** The page column: the whole report, top to bottom, on the page surface. */
export const Frame = styled.div`
	display: flex;
	flex-direction: column;
	gap: ${(p) => p.theme.offsets.section};
	min-height: 100%;
	padding: ${(p) => p.theme.offsets.page};
	background-color: ${(p) => p.theme.colors.section};
	color: ${(p) => p.theme.colors.sectionContent};
	/* The page's own base typography: the report still reads at the same size,
	   leading and sans face as the report it replaces — every screen inherits
	   this, and a component only overrides the role it changes. */
	font-family: ${(p) => p.theme.font.family.title};
	font-size: calc(${(p) => p.theme.font.sizes.small} + ${(p) => p.theme.border.size} * 2);
	line-height: 1.5;

	/* The two page-wide rules the reset would otherwise take away: a code sample
	   reads as code wherever it appears, and a <strong> is bold rather than the
	   size it happens to sit in (the baseline's own body rules, README §6). */
	& code,
	& pre {
		font-family: ${(p) => p.theme.font.family.text};
	}

	& strong,
	& h1 {
		font-weight: 700;
	}
`;

/** The legend strip under the screens: one wrapping line of tone explanations. */
export const LegendBar = styled.div`
	display: flex;
	flex-wrap: wrap;
	align-items: baseline;
	gap: ${(p) => p.theme.offsets.elementContent};
	padding-top: ${(p) => p.theme.offsets.section};
	border-top: ${(p) => p.theme.border.size} solid ${(p) => p.theme.colors.status?.edge?.background ?? p.theme.colors.highlighted};
	font-size: ${(p) => p.theme.font.sizes.small};
	color: ${(p) => p.theme.colors.status?.faint?.content ?? p.theme.colors.sectionContent};
`;

/** The main region: the route's screen, growing to fill the page. */
export const Main = styled.main`
	flex: 1 1 auto;
	min-width: 0;
`;
