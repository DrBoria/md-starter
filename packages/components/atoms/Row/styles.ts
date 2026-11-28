import styled from "styled-components";

/**
 * The row's structure: flex, baseline-aligned (a badge and a title sit on the
 * same line of type), wrapping so a narrow panel stacks instead of overflowing,
 * and the element gap between the items.
 */
export const RowBox = styled.div`
	display: flex;
	align-items: baseline;
	flex-wrap: wrap;
	gap: ${({ theme }) => theme.offsets.elementContent};
	min-width: 0;
`;
