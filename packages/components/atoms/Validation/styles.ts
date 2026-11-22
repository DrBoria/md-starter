import styled, { css } from "styled-components";

/**
 * The validation message. Its colour is the consuming theme's own status entry
 * for the `failed` key, falling back to the plain section content colour when
 * that theme declares no such status (README §3.4 — the component knows no
 * status vocabulary, it only names the key the application supplies).
 */
export const StyledErrorValidationMessage = styled.div`
  color: ${({ theme }) => theme.colors.status?.failed?.content ?? theme.colors.sectionContent};
  font-size: ${({ theme }) => theme.font.sizes.small};
  font-weight: ${({ theme }) => theme.font.weight.text};
  margin-top: ${({ theme }) => theme.offsets.elementContent};
`;

/*
 * The invalid state: the resting bottom rule turns into the `failed` status
 * surface colour, or the content colour when the theme declares no such status.
 */
const errorRule = css`
  border-bottom-color: ${({ theme }) =>
    theme.colors.status?.failed?.background ?? theme.colors.sectionContent};
`;

/**
 * The field wrapper that marks an invalid input with a bottom rule. At rest the
 * rule is transparent; on error it takes the `failed` status surface colour,
 * falling back to the section content colour when the theme declares none
 * (README §3.4). The baseline's viking-only dashed thicker rule has no
 * contract field, so every theme now uses the shared border size (documented
 * deviation).
 */
export const StyledErrorValidationContainer = styled.div<{ $isError: boolean }>`
  border-bottom: ${({ theme }) => theme.border.size} solid transparent;

  ${({ $isError }) => $isError && errorRule}
`;
