import styled from "styled-components";

/**
 * A link's ink at rest is the section CONTENT colour, or the status the caller
 * names — never the accent: README §4.3 allows the accent only in a hover or
 * other state, so the hover fragment of the theme carries whatever change the
 * zone wants (`effects.interaction.hover`), and the underline alone says "link".
 * A caller whose block already reads as a list of links turns the underline off
 * (`$underline={false}`) and keeps the hover.
 */
export const LinkAnchor = styled.a<{ $status?: string; $underline?: boolean }>`
	color: ${({ $status, theme }) =>
		$status ? (theme.colors.status?.[$status]?.content ?? theme.colors.sectionContent) : theme.colors.sectionContent};
	text-decoration: ${({ $underline = true }) => ($underline ? "underline" : "none")};
	border-radius: ${({ theme }) => theme.border.radius};
	transition: color ${({ theme }) => theme.animation.speed.fast} ${({ theme }) => theme.animation.easing.standard};

	&:hover {
		${({ theme }) => theme.effects.interaction.hover}
	}
`;
