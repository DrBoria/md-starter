import styled, { css } from "styled-components";
import { vikingTheme } from "./themes/viking";
import { liquidGlassTheme } from "./themes/liquid-glass";

export const PaginationContainer = styled.div`
  display: flex;
  justify-content: center;
  align-items: center;
  padding: ${({ theme }) => theme.offsets.elementContent} 0;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.offsets.elementContent};
`;

export const PageNumber = styled.button<{ $active: boolean }>`
  background-color: ${({ $active, theme }) =>
    $active ? theme.colors.highlighted : theme.colors.overlay};
  color: ${({ $active, theme }) => ($active ? theme.colors.highlightedContent : theme.colors.sectionContent)};
  /*
   * The border width and radius are COMPLETE CSS lengths from the theme
   * (README §5.4). The colour traces the button's own content colour
   * (currentColor), which is the entityContent pair per README §4.1 — the
   * baseline used the legacy colors.disabled token, so the accent/selection
   * border adopts the pair colour instead of a stored grey (decision В1).
   * An explicit border on every button also prevents the browser's native
   * 2px outset button border from leaking through.
   */
  border: ${({ theme }) => theme.border.size} solid currentColor;
  margin: 0 ${({ theme }) => theme.offsets.elementContent};
  padding: ${({ theme }) => theme.offsets.elementContent};
  cursor: pointer;
  border-radius: ${({ theme }) => theme.border.radius};
  font-weight: ${({ $active }) => ($active ? "bold" : "normal")};

  &:hover {
    background-color: ${({ theme }) => theme.colors.highlighted};
    color: ${({ theme }) => theme.colors.highlightedContent};
  }

  /* Theme Support */
  ${({ theme }) => theme?.theme === 'viking' && vikingTheme}
  ${({ theme }) => theme?.theme === 'liquid-glass' && liquidGlassTheme}
`;

export const ArrowButton = styled.button`
  background-color: transparent;
  color: ${({ theme }) => theme.colors.highlighted};
  border: none;
  margin: 0 ${({ theme }) => theme.offsets.elementContent};
  padding: ${({ theme }) => theme.offsets.elementContent};
  cursor: pointer;
  font-weight: bold;

  &:hover {
    color: ${({ theme }) => theme.colors.highlightedContent};
    text-shadow: ${({ theme }) => theme.shadows.content};
  }

  &:disabled {
    /* Border traces the disabled content colour (state, not a stored zone). */
    border: ${({ theme }) => theme.border.size} solid currentColor;
    color: ${({ theme }) => theme.colors.disabled};
    cursor: not-allowed;
  }

  /* Theme Support - Arrow Specific */
  ${({ theme }) => theme?.theme === 'viking' && css`
    font-family: ${theme.font.family.text};
    text-transform: uppercase;
    letter-spacing: 1px;
  `}
`;

export const Dots = styled.span`
  margin: 0 ${({ theme }) => theme.offsets.elementContent};
  font-weight: bold;
`;
