import styled from "styled-components";

/**
 * The stat tile: the zone's overlay layer as its own surface, a hairline in the
 * zone's edge chrome key, the contract radius and the inner padding. It is one
 * grid cell, so it owns no width.
 */
export const StatCell = styled.div`
	background: ${({ theme }) => theme.colors.overlay};
	border: ${({ theme }) => theme.border.size} solid
		${({ theme }) => theme.colors.status?.edge?.background ?? theme.colors.highlighted};
	border-radius: ${({ theme }) => theme.border.radius};
	padding: calc(${({ theme }) => theme.offsets.elementContent} * 1.25) calc(${({ theme }) => theme.offsets.betweenElements});
`;

/**
 * The number itself: the zone's large size plus the inner inset less the two
 * hairlines (computed from the scale), heavy, on a tight line height, in the
 * status's content ink or the section content when no status is named.
 */
export const StatValue = styled.div<{ $status?: string }>`
	font-size: calc(
		${({ theme }) => theme.font.sizes.large} + ${({ theme }) => theme.offsets.elementContent} - ${({ theme }) => theme.border.size} * 2
	);
	/* The step-0 baseline's number: heavy, on a tight measure (README §6). */
	font-weight: 700;
	line-height: 1.2;
	color: ${({ theme, $status }) =>
		$status ? (theme.colors.status?.[$status]?.content ?? theme.colors.sectionContent) : theme.colors.sectionContent};
`;
