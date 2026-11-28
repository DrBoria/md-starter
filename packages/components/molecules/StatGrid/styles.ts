import styled from "styled-components";

/**
 * The strip of stat cells: as many columns as fit, each at least seven section
 * offsets wide (a number plus its caption), and never wider than one line of
 * numbers. The gap is the zone's inner gap so the cells read as one block.
 */
export const StatGridBox = styled.div`
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(calc(${({ theme }) => theme.offsets.section} * 7), 1fr));
	gap: ${({ theme }) => theme.offsets.elementContent};
`;
