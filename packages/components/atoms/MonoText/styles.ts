import styled from "styled-components";

/**
 * The mono fragment: the zone's text family and its regular step, in the
 * section content ink (it sits ON the section surface, README §3.1), wrapping
 * anywhere so a long path breaks instead of overflowing.
 */
export const MonoBox = styled.code`
	font-family: ${({ theme }) => theme.font.family.text};
	font-size: ${({ theme }) => theme.font.sizes.regular};
	color: ${({ theme }) => theme.colors.sectionContent};
	overflow-wrap: anywhere;
`;
