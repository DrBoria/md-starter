import styled from "styled-components";

/**
 * The aside itself: the zone's small step in its faint chrome ink. No surface
 * of its own — it sits on whatever the caller owns.
 */
export const SubtleBox = styled.span`
	color: ${({ theme }) => theme.colors.status?.faint?.content ?? theme.colors.sectionContent};
	font-size: ${({ theme }) => theme.font.sizes.small};
`;
