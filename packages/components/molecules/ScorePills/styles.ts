import styled from "styled-components";

/**
 * The row the pills wrap in: a plain flex line with the inner gap, so the pills
 * break between each other and never inside one.
 */
export const PillsRow = styled.div`
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: ${({ theme }) => theme.offsets.elementContent};
`;
