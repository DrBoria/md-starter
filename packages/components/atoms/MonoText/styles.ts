import styled from "styled-components";

/**
 * The mono fragment: the zone's text family and its regular step, in the
 * section content ink (it sits ON the section surface, README §3.1) or in one of
 * the zone's two chrome inks for a secondary fragment; wrapping anywhere so a
 * long path breaks instead of overflowing.
 */
export const MonoBox = styled.code<{ $tone?: "default" | "dim" | "faint"; $size?: "regular" | "small" }>`
	font-family: ${({ theme }) => theme.font.family.text};
	font-size: ${({ $size, theme }) => ($size === "small" ? theme.font.sizes.small : theme.font.sizes.regular)};
	color: ${({ $tone, theme }) =>
		$tone === "dim"
			? (theme.colors.status?.dim?.content ?? theme.colors.sectionContent)
			: $tone === "faint"
				? (theme.colors.status?.faint?.content ?? theme.colors.sectionContent)
				: theme.colors.sectionContent};
	overflow-wrap: anywhere;
`;
