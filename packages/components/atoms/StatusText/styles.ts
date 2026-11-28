import styled from "styled-components";

/**
 * The text itself: the title weight at the inherited type step, painted in the
 * ink of the status the caller names — the pair's `content` channel, which is
 * the same ink the swatch, the chip and the diff mark read (README §3.4). With
 * no status the text falls back to the zone's section content colour, so an
 * unkeyed word still reads as body text.
 */
export const StatusBox = styled.span<{ $status?: string }>`
	color: ${({ $status, theme }) =>
		$status ? (theme.colors.status?.[$status]?.content ?? theme.colors.sectionContent) : theme.colors.sectionContent};
	font-weight: ${({ theme }) => theme.font.weight.title};
`;
