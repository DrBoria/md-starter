import styled from "styled-components";

/**
 * The empty state's box: vertical breathing room of a section plus the
 * between-elements gap (computed, never a new number — README §1), one element
 * gap at the sides, centred text in the zone's faint chrome ink.
 */
export const EmptyBox = styled.div`
	padding: calc(${({ theme }) => theme.offsets.section} + ${({ theme }) => theme.offsets.betweenElements})
		${({ theme }) => theme.offsets.elementContent};
	text-align: center;
	color: ${({ theme }) => theme.colors.status?.faint?.content ?? theme.colors.sectionContent};
	font-size: calc(${({ theme }) => theme.font.sizes.small} + ${({ theme }) => theme.border.size});
`;
