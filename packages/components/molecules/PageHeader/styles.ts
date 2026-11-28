import styled from "styled-components";

// The header line's style blocks. The frame that wraps it (page padding) belongs
// to the page that draws it, not to its header — so only the line itself lives
// here.

/**
 * The header line: the title and whatever the page puts beside it (a version
 * chip, a run summary) on one baseline, closed by a hairline in the zone's edge
 * chrome key and spaced by the section rhythm.
 */
export const HeaderLine = styled.header`
	display: flex;
	flex-wrap: wrap;
	align-items: baseline;
	gap: ${({ theme }) => theme.offsets.betweenElements};
	padding-bottom: ${({ theme }) => theme.offsets.betweenElements};
	border-bottom: ${({ theme }) => theme.border.size} solid
		${({ theme }) => theme.colors.status?.edge?.background ?? theme.colors.highlighted};
	margin-bottom: ${({ theme }) => theme.offsets.section};
`;

/** The page title: one step above the large size, in the zone's title role. */
export const HeaderTitle = styled.h1`
	font-size: calc(${({ theme }) => theme.font.sizes.large} + ${({ theme }) => theme.border.size} * 3);
	margin: 0;
	letter-spacing: ${({ theme }) => theme.font.spacing};
	color: ${({ theme }) => theme.colors.sectionContent};
`;
