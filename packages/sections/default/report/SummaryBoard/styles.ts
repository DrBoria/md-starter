import styled from "styled-components";
import type { DefaultTheme } from "styled-components";

// Style blocks for the summary board. Every value reads
// the nearest `@md` contract zone theme the report root installs: sizes are a
// `calc()` over the theme's rhythm and type scale (README §1).

type Themed = { theme: DefaultTheme };
const edge = (p: Themed): string => p.theme.colors.status?.edge?.background ?? p.theme.colors.highlighted;
const dim = (p: Themed): string => p.theme.colors.status?.dim?.content ?? p.theme.colors.sectionContent;
const accent = (p: Themed): string => p.theme.colors.status?.accent?.content ?? p.theme.colors.highlighted;
const faint = (p: Themed): string => p.theme.colors.status?.faint?.content ?? p.theme.colors.sectionContent;

// The tile grid: as many equal panels as fit, one column on narrow screens.
export const Grid = styled.div`
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(calc(${(p) => p.theme.offsets.section} * 20), 1fr));
	gap: ${(p) => p.theme.offsets.betweenElements};
	margin-top: ${(p) => p.theme.offsets.betweenElements};
`;

// One summary line (badge, text, count); the dashed rule separates entries and
// the last line drops it.
export const Line = styled.div`
	display: flex;
	align-items: baseline;
	gap: ${(p) => p.theme.offsets.elementContent};
	padding: calc(${(p) => p.theme.offsets.elementContent} / 2) 0;
	border-bottom: ${(p) => p.theme.border.size} dashed ${edge};
	font-size: calc(${(p) => p.theme.font.sizes.regular} + ${(p) => p.theme.border.size} / 2);
	min-width: 0;

	&:last-child {
		border-bottom: none;
	}
`;

// The flexible middle of a line: takes the spare width and wraps long text. A
// signal's description is the panel's quiet voice, so it reads in dim ink.
export const Grow = styled.span<{ $dim?: boolean }>`
	flex: 1 1 auto;
	min-width: 0;
	overflow-wrap: anywhere;
	color: ${(p) => (p.$dim ? dim(p) : "inherit")};
`;

// A group's name, opening its own page: the page's link ink.
export const GroupLink = styled.a`
	color: ${accent};
	text-decoration: none;
`;

// The "all groups" way out of the panel: the link ink one type step down, so it
// sits beside the panel's heading without competing with it.
export const AllLink = styled.a`
	color: ${accent};
	font-size: ${(p) => p.theme.font.sizes.small};
	text-decoration: none;
`;

// The name of a comparison group on the verdict panel: semibold (the measured
// baseline's 600, one step under the zone's title weight) and wide enough that
// the descriptions below it start on one column.
export const SignalName = styled.span`
	font-weight: 600;
	min-width: calc(${(p) => p.theme.offsets.section} * 6);
`;

// The explanatory paragraph under a panel: the report's own wording, quiet.
/** The panel head's meta line: the page's quiet ink one step under the body. */
export const PanelNote = styled.span`
	font-size: ${(p) => p.theme.font.sizes.small};
	color: ${faint};
`;

export const Note = styled.p`
	margin: 0;
	margin-top: ${(p) => p.theme.offsets.betweenElements};
	font-size: ${(p) => p.theme.font.sizes.regular};
	color: ${(p) => p.theme.colors.status?.dim?.content ?? p.theme.colors.sectionContent};
`;

// The small line under a group's name: where its canonical value lives, one
// hairline step under the row's own size.
export const FaintLine = styled.div`
	font-size: calc(${(p) => p.theme.font.sizes.small} - ${(p) => p.theme.border.size} / 2);
	color: ${(p) => p.theme.colors.status?.faint?.content ?? p.theme.colors.sectionContent};
`;
