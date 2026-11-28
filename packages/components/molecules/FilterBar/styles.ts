import styled from "styled-components";

/**
 * The filter block: a column of lines, one element gap apart. Layout only —
 * the bar never paints; each control it holds carries its own surface and ink.
 */
export const Bar = styled.div`
	display: flex;
	flex-direction: column;
	gap: ${({ theme }) => theme.offsets.betweenElements};
`;

/**
 * One line: caption and controls in a row that wraps when the panel is narrow,
 * with the same gap the column uses between its lines.
 */
export const FilterRow = styled.div`
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: ${({ theme }) => theme.offsets.betweenElements};
`;
