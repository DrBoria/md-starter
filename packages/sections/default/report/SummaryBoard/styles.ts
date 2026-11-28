import styled from "styled-components";

/**
 * The band of panels under the counters: as many equal columns as fit and one on
 * a narrow screen. The gaps and the rhythm around the band are the zone's; the
 * panels themselves are `Panel`s, so this file arranges and never paints.
 */
export const Grid = styled.div`
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(calc(${({ theme }) => theme.offsets.section} * 20), 1fr));
	gap: ${({ theme }) => theme.offsets.betweenElements};
`;

/**
 * The paragraph under a panel's rows: it starts one rhythm below the last row,
 * the same distance the rows keep from each other, so it reads as the panel's
 * conclusion rather than as one more row.
 */
export const NoteBlock = styled.div`
	margin-top: ${({ theme }) => theme.offsets.betweenElements};
`;

/**
 * The verdict lines: a signal name, its explanation and its weight on three
 * shared columns, so every explanation starts at the same x whatever the name
 * is. The first column is as wide as the widest name (`max-content`), never a
 * typed width, and the explanation takes the rest without pushing the chip out.
 */
export const SignalGrid = styled.div`
	display: grid;
	grid-template-columns: max-content minmax(0, 1fr) auto;
	column-gap: ${({ theme }) => theme.offsets.betweenElements};
	align-items: center;
`;

/**
 * The slot of the rule under a verdict line: it runs across all three of its
 * columns. The rule itself is a `Separator` put there as a child, so its own
 * dashed props reach the atom instead of being read by a wrapper.
 */
export const SignalRuleSlot = styled.div`
	grid-column: 1 / -1;
`;
