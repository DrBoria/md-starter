import styled from "styled-components";

/**
 * The status badge surface plus its content. Both colours are resolved from the
 * nearest theme's `colors.status` map for `$status`, falling back to the plain
 * section pair when the theme has no such key (README §3.4).
 */
export const StateContainer = styled.div<{ $status?: string }>`
  display: inline-flex;
  align-items: center;
  gap: ${({ theme }) => theme.offsets.elementContent};
  position: relative;
  padding: ${({ theme }) => theme.offsets.elementContent};
  border-radius: ${({ theme }) => theme.border.radius};
  background-color: ${({ $status = "", theme }) => theme.colors.status?.[$status]?.background ?? theme.colors.section};
  color: ${({ $status = "", theme }) => theme.colors.status?.[$status]?.content ?? theme.colors.sectionContent};
`;

/**
 * The status dot is filled with the badge's content colour via `currentColor`:
 * the dot is a glyph read on the surface, so it reuses the label's colour.
 */
export const StatusDot = styled.div`
  width: ${({ theme }) => theme.elements.icons.width};
  height: ${({ theme }) => theme.elements.icons.height};
  border-radius: 50%;
  background-color: currentColor;
  position: relative;
  flex-shrink: 0;
`;
