import styled from "styled-components";

// The legend's style blocks: a wrapped line under the content, separated from it
// by a dashed hairline, and one square swatch per entry.

/**
 * The legend line: entries wrap, the section rhythm separates it from the
 * content, and a dashed hairline in the zone's edge chrome key marks it as a
 * footnote rather than another section.
 */
export const LegendLine = styled.div`
	display: flex;
	flex-wrap: wrap;
	gap: ${({ theme }) => theme.offsets.betweenElements};
	margin-top: ${({ theme }) => theme.offsets.betweenElements};
	padding-top: ${({ theme }) => theme.offsets.betweenElements};
	border-top: ${({ theme }) => theme.border.size} dashed
		${({ theme }) => theme.colors.status?.edge?.background ?? theme.colors.highlighted};
	font-size: ${({ theme }) => theme.font.sizes.small};
	color: ${({ theme }) => theme.colors.status?.faint?.content ?? theme.colors.sectionContent};
`;

/**
 * One entry's swatch: a small square filled with the status's content ink, so
 * the legend cannot disagree with the mark it explains (README §3.4: one status,
 * one pair, every reader takes the same channel).
 */
export const Swatch = styled.span<{ $status?: string }>`
	display: inline-block;
	width: calc(${({ theme }) => theme.offsets.betweenElements} - ${({ theme }) => theme.border.size} * 2);
	height: calc(${({ theme }) => theme.offsets.betweenElements} - ${({ theme }) => theme.border.size} * 2);
	border-radius: calc(${({ theme }) => theme.border.radius} / 3);
	background: ${({ $status, theme }) =>
		($status ? theme.colors.status?.[$status] : undefined)?.content ?? theme.colors.section};
	margin-right: calc(${({ theme }) => theme.offsets.betweenElements} / 2 - ${({ theme }) => theme.border.size});
	vertical-align: baseline;
`;
