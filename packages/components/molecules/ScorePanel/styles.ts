import styled from "styled-components";

// The style blocks of the score panel. Every length is a formula over the zone's
// rhythm (README §4: a style block reads the contract, it does not type a size),
// and every colour comes from the zone's `colors.status` map or the section pair.

/**
 * One part row: a fixed label column, the weight bar, the contribution number.
 * Fixed at six section offsets / auto / eight large sizes so every row's track
 * lines up whatever the labels say.
 */
export const PartRow = styled.div`
	display: grid;
	grid-template-columns: calc(${({ theme }) => theme.offsets.section} * 6) minmax(0, 1fr)
		calc(${({ theme }) => theme.font.sizes.large} * 8);
	align-items: center;
	gap: ${({ theme }) => theme.offsets.elementContent};
	margin-bottom: calc(${({ theme }) => theme.offsets.elementContent} - ${({ theme }) => theme.border.size} * 2);
`;

/** The bar's groove: a pill-shaped trough on the zone's overlay layer. */
export const Track = styled.div`
	position: relative;
	height: calc(${({ theme }) => theme.offsets.elementContent} + ${({ theme }) => theme.border.size} * 2);
	border-radius: calc(${({ theme }) => theme.border.radius} * 100);
	background: ${({ theme }) => theme.colors.overlay};
	border: ${({ theme }) => theme.border.size} solid
		${({ theme }) => theme.colors.status?.edge?.background ?? theme.colors.highlighted};
	overflow: hidden;
`;

/**
 * The filled share of the bar; `$applied=false` dims it so a gate that did not
 * fire reads differently from one that did (state, not colour — the ink is still
 * the status's content channel).
 */
export const Fill = styled.div<{ $score: number; $status?: string; $applied?: boolean }>`
	position: absolute;
	inset: 0 auto 0 0;
	width: ${({ $score }) => `${Math.round($score * 100)}%`};
	background: ${({ $status, theme }) =>
		($status ? theme.colors.status?.[$status] : undefined)?.content ?? theme.colors.section};
	opacity: ${({ $applied }) => ($applied ? 1 : 0.25)};
`;

/** The part's name in its status ink, one weight above body text. */
export const PartLabel = styled.span<{ $status?: string }>`
	font-weight: ${({ theme }) => theme.font.weight.title};
	color: ${({ $status, theme }) =>
		($status ? theme.colors.status?.[$status] : undefined)?.content ?? theme.colors.sectionContent};
`;

/** A wrapped row of fact chips under a part row. */
export const FactRow = styled.div`
	display: flex;
	flex-wrap: wrap;
	gap: calc(${({ theme }) => theme.offsets.elementContent} / 2);
	margin: 0 0 calc(${({ theme }) => theme.offsets.elementContent} + ${({ theme }) => theme.border.size} * 2);
`;

/**
 * One fact chip: a monospace key/value pair on an overlay surface, so it reads
 * as data rather than prose (the zone's `text` role is already monospace).
 */
export const Fact = styled.span`
	font-family: ${({ theme }) => theme.font.family.text};
	font-size: calc(${({ theme }) => theme.font.sizes.small} - ${({ theme }) => theme.border.size});
	padding: ${({ theme }) => theme.border.size} calc(${({ theme }) => theme.offsets.elementContent} - ${({ theme }) => theme.border.size} * 2);
	border-radius: calc(${({ theme }) => theme.border.radius} - ${({ theme }) => theme.border.size} * 2);
	color: ${({ theme }) => theme.colors.status?.dim?.content ?? theme.colors.sectionContent};
	background: ${({ theme }) => theme.colors.overlay};
	border: ${({ theme }) => theme.border.size} solid
		${({ theme }) => theme.colors.status?.edge?.background ?? theme.colors.highlighted};
`;

/** The list of sentences explaining the score, indented like a quotation. */
export const NoteList = styled.ul`
	margin: 0;
	padding-left: calc(${({ theme }) => theme.offsets.section} + ${({ theme }) => theme.border.size} * 2);
	font-size: ${({ theme }) => theme.font.sizes.regular};
	color: ${({ theme }) => theme.colors.status?.dim?.content ?? theme.colors.sectionContent};
`;

/**
 * One sentence; with `$status` it takes that status's content ink, so the reason
 * a high score was rejected stands out from ordinary facts.
 */
export const Note = styled.li<{ $status?: string }>`
	margin-bottom: calc(${({ theme }) => theme.border.size} * 3);
	color: ${({ $status, theme }) =>
		($status ? theme.colors.status?.[$status] : undefined)?.content ??
		theme.colors.status?.dim?.content ??
		theme.colors.sectionContent};
`;

/** The leading mark of the action line, painted in the zone's ok ink. */
export const ActionMark = styled.strong`
	color: ${({ theme }) => theme.colors.status?.ok?.content ?? theme.colors.sectionContent};
`;

/** The action line under the notes: one step of rhythm above the list, one size up. */
export const ActionBlock = styled.div`
	margin-top: ${({ theme }) => theme.offsets.betweenElements};
	font-size: calc(${({ theme }) => theme.font.sizes.small} + ${({ theme }) => theme.border.size});
`;
