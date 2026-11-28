import styled from "styled-components";

// The tab strip's style blocks: a wrapping nav and one pill-shaped link per tab,
// the active one filled so it reads as the current page rather than a link.

/** The strip under a header: tabs wrap, the section rhythm closes the block. */
export const TabStrip = styled.nav`
	display: flex;
	flex-wrap: wrap;
	gap: calc(${({ theme }) => theme.border.size} * 4);
	margin-bottom: ${({ theme }) => theme.offsets.section};
`;

/**
 * One tab. The active tab takes the overlay fill, the section content ink and a
 * highlighted border; an idle tab is transparent text in the dim chrome ink, and
 * hovering it never underlines (it is navigation, not prose).
 */
export const TabItem = styled.a<{ $active?: boolean }>`
	padding: calc(${({ theme }) => theme.border.size} * 6) calc(${({ theme }) => theme.offsets.betweenElements});
	border-radius: ${({ theme }) => theme.border.radius};
	font-size: calc(${({ theme }) => theme.font.sizes.small} + ${({ theme }) => theme.border.size});
	font-weight: 600;
	color: ${({ $active, theme }) =>
		$active ? theme.colors.sectionContent : (theme.colors.status?.dim?.content ?? theme.colors.sectionContent)};
	background: ${({ $active, theme }) => ($active ? theme.colors.overlay : "transparent")};
	border: ${({ theme }) => theme.border.size} solid
		${({ $active, theme }) => ($active ? theme.colors.highlighted : "transparent")};

	&:hover {
		text-decoration: none;
		color: ${({ theme }) => theme.colors.sectionContent};
	}
`;
