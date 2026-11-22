import styled from "styled-components";
import type { DefaultTheme } from "styled-components";

/** A named layer from the theme's `zIndex` map. */
type ZIndexName = keyof DefaultTheme["zIndex"];

/**
 * The page header is a section surface pinned to the top: the section pair
 * paints it, an explicit bottom rule in the content colour closes it (a border
 * is the zone's outline, README §4.1), and the height comes from the shared
 * header element so media queries stay in one place. The texture reaches both
 * `background-image` (viking noise) and `backdrop-filter` (glass blur), each
 * property keeping the value it understands (README §4.1, §5.3).
 */
export const StyledHeader = styled.header<{ $zIndex?: ZIndexName }>`
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: ${({ theme }) => theme.elements.header.height};
  background: ${({ theme }) => theme.colors.section};
  display: flex;
  justify-content: center;
  align-items: center;
  border-bottom: ${({ theme }) => theme.border.size} solid ${({ theme }) => theme.colors.sectionContent};
  box-shadow: ${({ theme }) => theme.shadows.section};
  background-image: ${({ theme }) => theme.effects.texture};
  backdrop-filter: ${({ theme }) => theme.effects.texture};
  z-index: ${({ theme, $zIndex }) => ($zIndex ? theme.zIndex[$zIndex] : theme.zIndex.content)};
`;
