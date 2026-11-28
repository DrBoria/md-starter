import styled from "styled-components";

/**
 * The aside itself: the zone's small step in its faint chrome ink. No surface
 * of its own — it sits on whatever the caller owns. `$grow` makes it the
 * flexible item of a row: it takes the spare width and breaks a long word
 * instead of pushing the items after it out of the line.
 */
export const SubtleBox = styled.span<{ $grow?: boolean }>`
	color: ${({ theme }) => theme.colors.status?.faint?.content ?? theme.colors.sectionContent};
	font-size: ${({ theme }) => theme.font.sizes.small};
	${({ $grow }) =>
		$grow
			? `flex: 1 1 0;
	min-width: 0;
	overflow-wrap: anywhere;`
			: ""}
`;
