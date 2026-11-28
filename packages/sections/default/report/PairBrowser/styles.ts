import styled from "styled-components";
import type { DefaultTheme } from "styled-components";

// Style blocks for the pair screen: the two-pane layout, the mode bar, the column
// head and the detail list. Every value reads the nearest `@md` contract zone
// theme the report root installs — the chrome inks via the zone's
// `colors.status` map (edge/dim/faint), the inner surface via `colors.overlay`,
// geometry as a `calc()` over the zone's rhythm (README §1).
//
// The board's own colours are NOT here: it is drawn inside the pair zone theme,
// which is installed around the board alone (README §2/§6).

type Themed = { theme: DefaultTheme };
const edge = (p: Themed): string => p.theme.colors.status?.edge?.background ?? p.theme.colors.highlighted;
const dim = (p: Themed): string => p.theme.colors.status?.dim?.content ?? p.theme.colors.sectionContent;
const faint = (p: Themed): string => p.theme.colors.status?.faint?.content ?? p.theme.colors.sectionContent;
const ink = (p: Themed, tone: string | undefined): string =>
	(tone ? p.theme.colors.status?.[tone]?.content : undefined) ?? p.theme.colors.status?.accent?.content ?? p.theme.colors.sectionContent;

/** The two panes: the list of findings, then the one that is open. */
export const Layout = styled.div`
	display: grid;
	grid-template-columns: minmax(0, 1fr) minmax(0, 2.6fr);
	gap: ${(p) => p.theme.offsets.section};
	align-items: start;
`;

/** The rounded frame that holds the mode bar, the head, the board and the legend. */
export const Frame = styled.div`
	display: flex;
	flex-direction: column;
	gap: ${(p) => p.theme.offsets.elementContent};
	border: ${(p) => p.theme.border.size} solid ${edge};
	border-radius: ${(p) => p.theme.border.radius};
	overflow: hidden;
	background: ${(p) => p.theme.colors.overlay ?? p.theme.colors.section};
`;

/** The mode/control bar along the top of the frame. */
export const Bar = styled.div`
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: calc(${(p) => p.theme.offsets.elementContent} / 2);
	padding: ${(p) => p.theme.offsets.elementContent};
	border-bottom: ${(p) => p.theme.border.size} solid ${edge};
	font-size: calc(${(p) => p.theme.font.sizes.small} - ${(p) => p.theme.border.size} / 2);
`;

/** One mode of the strip; the dot carries the mode's own status pair. */
export const Mode = styled.button<{ $on?: boolean; $status?: string }>`
	display: inline-flex;
	align-items: center;
	gap: calc(${(p) => p.theme.offsets.elementContent} * 0.75);
	padding: calc(${(p) => p.theme.border.size} * 3)
		calc(${(p) => p.theme.offsets.elementContent} + ${(p) => p.theme.border.size});
	border-radius: 999px;
	border: ${(p) => p.theme.border.size} solid ${(p) => (p.$on && p.$status ? ink(p, p.$status) : edge(p))};
	background: ${(p) => (p.$on && p.$status ? `${ink(p, p.$status)}22` : "transparent")};
	color: ${(p) => (p.$on ? p.theme.colors.sectionContent : dim(p))};
	font: inherit;
	cursor: pointer;
`;

/** The little status dot beside a mode or a legend entry. */
export const Dot = styled.span<{ $status?: string }>`
	width: calc(${(p) => p.theme.offsets.elementContent} / 2);
	height: calc(${(p) => p.theme.offsets.elementContent} / 2);
	border-radius: 50%;
	background: ${(p) => (p.$status ? (p.theme.colors.status?.[p.$status]?.background ?? edge(p)) : edge(p))};
`;

/** A gutter-width toggle beside the modes: the same pill at a smaller weight. */
export const GutterChip = styled.button<{ $on?: boolean }>`
	padding: 0 calc(${(p) => p.theme.offsets.elementContent} - ${(p) => p.theme.border.size});
	border-radius: 999px;
	border: ${(p) => p.theme.border.size} solid
		${(p) => (p.$on ? (p.theme.colors.highlighted ?? p.theme.colors.sectionContent) : edge(p))};
	background: ${(p) => (p.$on ? (p.theme.colors.overlay ?? "transparent") : "transparent")};
	color: ${(p) => (p.$on ? p.theme.colors.sectionContent : faint(p))};
	font: inherit;
	font-size: calc(${(p) => p.theme.font.sizes.small} - ${(p) => p.theme.border.size} * 1.5);
	cursor: pointer;
`;

/** The tone legend under the mode bar: one line per mark the board can draw. */
export const LegendRow = styled.div`
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: ${(p) => p.theme.offsets.elementContent};
	padding: 0 ${(p) => p.theme.offsets.elementContent} ${(p) => p.theme.offsets.elementContent};
	font-size: calc(${(p) => p.theme.font.sizes.small} - ${(p) => p.theme.border.size} / 2);
	color: ${dim};
`;

/** One legend line: a dot and its sentence, or a sentence alone. The dot is
 * inline-block with its own right margin, so the line needs no flex context.
 * `$ink` lifts the line to the page's own ink where the baseline did. */
export const LegendLine = styled.span<{ $ink?: boolean }>`
	color: ${(p) => (p.$ink === true ? p.theme.colors.sectionContent : "inherit")};
`;

/** A note pushed to the right end of a flex row: the legend's score, the corridor label. */
export const NoteRight = styled.span`
	margin-left: auto;
	color: ${faint};
`;

/** The list item's confidence, pushed to the right end of the names line: the
 * item's own ink, dimmed a step. */
export const ItemConf = styled.span`
	margin-left: auto;
	color: inherit;
	opacity: 0.8;
`;

/** The two names of a list item on one line, the right one ellipsized rather
 * than wrapped (a name is a label, not a paragraph). */
export const ItemName = styled.span`
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
`;

/** The column head: the mode's own template, one cell per column. */
export const Head = styled.div<{ $template: string }>`
	display: grid;
	grid-template-columns: ${(p) => p.$template};
	gap: ${(p) => p.theme.offsets.elementContent};
	padding: ${(p) => p.theme.border.size} ${(p) => p.theme.offsets.elementContent};
	font-size: calc(${(p) => p.theme.font.sizes.small} - ${(p) => p.theme.border.size});
	color: ${dim};
	background: ${(p) => p.theme.colors.overlay ?? p.theme.colors.section};
`;

/** One head cell: a path or a column name, ellipsized rather than wrapped. */
export const HeadCell = styled.div`
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
`;

/** The board's slot: the pair zone is installed here, so the frame keeps the page tone. */
export const BoardSlot = styled.div`
	min-width: 0;
`;

/** A sentence under a title: what the screen wants said about itself. */
export const Note = styled.p`
	margin: 0;
	font-size: calc(${(p) => p.theme.font.sizes.small} - ${(p) => p.theme.border.size} / 2);
	color: ${faint};
`;

/** The findings list: one link per finding, stacked. */
export const List = styled.div`
	display: flex;
	flex-direction: column;
	gap: calc(${(p) => p.theme.offsets.elementContent} / 2);
`;

/** One finding in the list; the open one is ringed in the zone's dim ink. */
export const Item = styled.a<{ $active?: boolean }>`
	display: flex;
	flex-direction: column;
	gap: calc(${(p) => p.theme.offsets.elementContent} / 2);
	padding: calc(${(p) => p.theme.offsets.elementContent} / 2);
	border: ${(p) => p.theme.border.size} solid ${(p) => (p.$active ? dim(p) : "transparent")};
	border-radius: ${(p) => p.theme.border.radius};
	background: ${(p) => (p.$active ? (p.theme.colors.overlay ?? p.theme.colors.section) : "transparent")};
	color: ${(p) => (p.$active ? p.theme.colors.sectionContent : dim(p))};
	font-size: ${(p) => p.theme.font.sizes.regular};
	text-decoration: none;
`;

/** The first line of a list item: the label chip and the two names. */
export const ItemHead = styled.div`
	display: flex;
	flex-wrap: wrap;
	align-items: baseline;
	gap: calc(${(p) => p.theme.offsets.elementContent} * 0.75);
	min-width: 0;
`;

/** The second line of a list item: the path, in fainter ink. An item is a link,
 * so the line is inline like the text it carries. */
export const ItemMeta = styled.span`
	font-size: ${(p) => p.theme.font.sizes.small};
	color: ${faint};
`;
