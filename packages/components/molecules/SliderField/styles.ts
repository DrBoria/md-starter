import styled from "styled-components";

/**
 * One captioned range input as a line: the caption, the track and its printed
 * value sit on one baseline row and take the zone's element gap between them.
 * The box is a `<label>`, so clicking the caption focuses the track.
 */
export const FieldBox = styled.label`
	display: flex;
	align-items: center;
	gap: ${({ theme }) => theme.offsets.elementContent};
`;

/**
 * The track itself: it takes the room the caption and the printed value leave
 * over (`flex: 1 1 auto` with `min-width: 0`, so a long caption or a wide number
 * never pushes it out of the row) and accents itself in the status pair's
 * content ink — the zone's highlight when the control carries no status.
 */
export const RangeInput = styled.input<{ $status?: string }>`
	flex: 1 1 auto;
	min-width: 0;
	accent-color: ${({ $status, theme }) =>
		$status ? (theme.colors.status?.[$status]?.content ?? theme.colors.highlighted) : theme.colors.highlighted};
`;
