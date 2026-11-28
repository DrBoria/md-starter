import { MonoText } from "@md-code/components/mono-text";
import styled from "styled-components";
import type { DefaultTheme } from "styled-components";

// Style blocks for the pair pane: the sentence under the title, the two places,
// the cluster's member switches, the stand-in for a pair with no board, the
// members list and the neighbour links at the head of the panel. Every value
// reads the nested pair zone the panel installs.

type Themed = { theme: DefaultTheme };
const edge = (p: Themed): string => p.theme.colors.status?.edge?.background ?? p.theme.colors.highlighted;
const dim = (p: Themed): string => p.theme.colors.status?.dim?.content ?? p.theme.colors.sectionContent;
const faint = (p: Themed): string => p.theme.colors.status?.faint?.content ?? p.theme.colors.sectionContent;
const inner = (p: Themed): string => p.theme.colors.overlay ?? p.theme.colors.section;

/** What the run says about this pair: one sentence, under the title. */
export const Message = styled.p`
	margin: 0 0 ${(p) => p.theme.offsets.elementContent};
	font-size: calc(${(p) => p.theme.font.sizes.regular} + ${(p) => p.theme.border.size} / 2);
	color: ${dim};
`;

/** The two places side by side: where the local item is, where the canonical is. */
export const Locs = styled.div`
	display: flex;
	flex-wrap: wrap;
	gap: ${(p) => p.theme.offsets.section};
	margin-bottom: ${(p) => p.theme.offsets.elementContent};
	font-size: ${(p) => p.theme.font.sizes.regular};
`;

/** One of the two places: its role, then the `path:line` it points at. */
export const Loc = styled.code`
	color: inherit;
`;

/** The cluster's member switches: the right column, one link per absorbed item. */
export const Switcher = styled.div`
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: calc(${(p) => p.theme.offsets.elementContent} / 2);
	margin-bottom: ${(p) => p.theme.offsets.elementContent};
`;

/** The switcher's own label: which column the switches replace. */
export const SwitcherLabel = styled.span`
	font-size: calc(${(p) => p.theme.font.sizes.small} - ${(p) => p.theme.border.size});
	letter-spacing: calc(${(p) => p.theme.font.spacing} * 3);
	text-transform: uppercase;
	color: ${faint};
`;

/** One member switch; the current member is ringed in the zone's dim ink. */
export const MemberTab = styled.a<{ $active?: boolean }>`
	display: inline-flex;
	flex-direction: column;
	padding: calc(${(p) => p.theme.offsets.elementContent} / 2) ${(p) => p.theme.offsets.elementContent};
	border: ${(p) => p.theme.border.size} solid ${(p) => (p.$active ? dim(p) : edge(p))};
	border-radius: ${(p) => p.theme.border.radius};
	color: ${(p) => (p.$active ? p.theme.colors.sectionContent : dim(p))};
	font-size: ${(p) => p.theme.font.sizes.small};
	text-decoration: none;
`;

/** The switch's second line: the place and the confidence, in fainter ink. */
export const MemberMeta = styled.span`
	font-family: ${(p) => p.theme.font.family.text};
	font-size: calc(${(p) => p.theme.font.sizes.small} - ${(p) => p.theme.border.size} * 1.5);
	color: ${faint};
`;

/** The stand-in for a pair the board cannot draw: the body, or why it is set aside. */
export const Stand = styled.div`
	padding: ${(p) => p.theme.offsets.elementContent}
		calc(${(p) => p.theme.offsets.elementContent} + ${(p) => p.theme.border.size} * 2);
	background: ${inner};
	border: ${(p) => p.theme.border.size} solid ${edge};
	border-radius: ${(p) => p.theme.border.radius};
	font-size: ${(p) => p.theme.font.sizes.regular};
	color: ${dim};
`;

/** A function body standing in for the board: monospaced and scrollable. */
export const Body = styled.pre`
	margin: 0;
	max-height: calc(${(p) => p.theme.offsets.section} * 12);
	overflow: auto;
	padding: ${(p) => p.theme.offsets.elementContent};
	background: ${inner};
	border: ${(p) => p.theme.border.size} solid ${edge};
	border-radius: ${(p) => p.theme.border.radius};
	font-size: calc(${(p) => p.theme.font.sizes.small} - ${(p) => p.theme.border.size} / 2);
	white-space: pre-wrap;
	color: ${(p) => p.theme.colors.sectionContent};
`;

/** One absorbed member in the members list. */
export const MemberRow = styled.div`
	padding: calc(${(p) => p.theme.offsets.elementContent} / 2) 0;
	border-bottom: ${(p) => p.theme.border.size} dashed ${edge};
	font-size: calc(${(p) => p.theme.font.sizes.regular} + ${(p) => p.theme.border.size} / 2);
`;

/** A member's place in the code, inside the members list: the mono face at the
 * row's own size, in the zone's dim ink. */
export const MemberPlace = styled(MonoText)`
	font-size: inherit;
	color: ${dim};
`;

/** The neighbour links: one either side of the open finding, then the group. */
export const NavRow = styled.div`
	display: flex;
	align-items: center;
	gap: calc(${(p) => p.theme.offsets.elementContent} + ${(p) => p.theme.border.size} * 2);
	margin-left: auto;
	font-size: ${(p) => p.theme.font.sizes.regular};
`;

/** A neighbour that does not exist: the arrow without a name, in the zone's faint ink. */
export const Spent = styled.span`
	opacity: 0.4;
`;

/** One neighbour link or the group's link. */
export const NavLink = styled.a`
	color: ${(p) => p.theme.colors.status?.accent?.content ?? p.theme.colors.sectionContent};
`;
