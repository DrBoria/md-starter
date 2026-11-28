import styled from "styled-components";

/**
 * The caption: one step below the zone's small size (computed from the scale,
 * never a new number), uppercase, in the zone's dim chrome ink, with three times
 * the zone's tracking so capitals do not run together.
 */
export const CaptionBox = styled.div`
	font-size: calc(${({ theme }) => theme.font.sizes.small} - ${({ theme }) => theme.border.size});
	color: ${({ theme }) => theme.colors.status?.dim?.content ?? theme.colors.sectionContent};
	text-transform: uppercase;
	letter-spacing: calc(${({ theme }) => theme.font.spacing} * 3);
`;
