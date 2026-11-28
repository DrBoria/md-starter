import styled from "styled-components";

/**
 * The stack's own structure: a column with the page's between-elements gap.
 * `min-width: 0` lets a wide child (a diff board, a long path) shrink instead of
 * pushing the page sideways. `$grow` makes the stack the flexible item of a
 * row: it takes the spare width and breaks a long word rather than widening.
 */
export const StackBox = styled.div<{ $grow?: boolean }>`
	display: flex;
	flex-direction: column;
	gap: ${({ theme }) => theme.offsets.betweenElements};
	min-width: 0;
	${({ $grow }) =>
		$grow
			? `flex: 1 1 0;
	overflow-wrap: anywhere;`
			: ""}
`;
