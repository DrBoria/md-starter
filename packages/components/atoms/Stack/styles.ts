import styled from "styled-components";

/**
 * The stack's own structure: a column with the page's between-elements gap.
 * `min-width: 0` lets a wide child (a diff board, a long path) shrink instead of
 * pushing the page sideways.
 */
export const StackBox = styled.div`
	display: flex;
	flex-direction: column;
	gap: ${({ theme }) => theme.offsets.betweenElements};
	min-width: 0;
`;
