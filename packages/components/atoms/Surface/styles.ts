import styled from "styled-components";

/**
 * The card surface: the zone's `section` colour, a hairline drawn in the zone's
 * `edge` chrome key (the theme ships no border colour — README §4.1 lets a
 * border read a pair colour), the contract radius, and the section padding.
 * `max-width`/`min-width` keep a card inside its column, not the page.
 */
export const SurfaceSection = styled.section<{ $status?: string }>`
	background: ${({ theme }) => theme.colors.section};
	border: ${({ theme }) => theme.border.size} solid
		${({ theme }) => theme.colors.status?.edge?.background ?? theme.colors.highlighted};
	border-radius: ${({ theme }) => theme.border.radius};
	padding: ${({ theme }) => theme.offsets.section};
	min-width: 0;
	max-width: 100%;
	${({ theme, $status }) =>
		$status
			? `border-left: calc(${theme.border.size} * 3) solid ${theme.colors.status?.[$status]?.content ?? theme.colors.highlighted};`
			: ""}
`;

/**
 * The heading line: the title takes the remaining width so a trailing control
 * stays right, and everything wraps on one baseline when the card narrows.
 */
export const Head = styled.header`
	display: flex;
	align-items: baseline;
	flex-wrap: wrap;
	gap: ${({ theme }) => theme.offsets.betweenElements};
	margin-bottom: ${({ theme }) => theme.offsets.betweenElements};
	min-width: 0;
`;

/**
 * The card heading in the zone's `title` role: the large step of the zone's
 * scale, the title weight, and the zone's tracking (a value the zone carries,
 * README §4.2).
 */
export const Title = styled.h2`
	font-size: ${({ theme }) => theme.font.sizes.large};
	font-weight: ${({ theme }) => theme.font.weight.title};
	letter-spacing: ${({ theme }) => theme.font.spacing};
	margin: 0;
	flex: 1 1 auto;
	min-width: 0;
	overflow-wrap: anywhere;
`;
