import { css } from "styled-components";

export const liquidGlassTheme = css`
  background: ${({ theme }) => theme.colors.overlay};
  padding: ${({ theme }) => theme.offsets.elementContent};
  border-radius: ${({ theme }) => theme.border.radius};
  border: ${({ theme }) => theme.border.size} solid ${({ theme }) => theme.colors.overlayActive};
`;
