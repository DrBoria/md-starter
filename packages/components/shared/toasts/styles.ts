import styled from "styled-components";

/** Fixed stack of toasts pinned to the bottom-right alert layer. */
export const ToastContainer = styled.div`
  position: fixed;
  bottom: ${({ theme }) => theme.offsets.section};
  right: ${({ theme }) => theme.offsets.section};
  z-index: ${({ theme }) => theme.zIndex.alert};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.offsets.elementContent};
`;

/**
 * A toast floats ABOVE the page, so it takes the `notification` shadow
 * (README §5.2) and the `section` pair for its surface/content. `$tone` is a
 * key of the nearest theme's `colors.status` map, falling back to that zone
 * when the key is absent (README §3.4) — the toast itself names no status.
 * The prop is an open `string` (the map defaults open, §3.4); an app narrows
 * it through its own `DefaultTheme` augmentation.
 */
export const ToastItem = styled.div<{ $tone?: string }>`
  min-width: ${({ theme }) => theme.elements.form.minWidth};
  max-width: ${({ theme }) => `calc(${theme.elements.form.minWidth} * 3)`};
  padding: ${({ theme }) => theme.offsets.elementContent};
  background: ${({ $tone = "", theme }) =>
    theme.colors.status?.[$tone]?.background ?? theme.colors.section};
  color: ${({ $tone = "", theme }) =>
    theme.colors.status?.[$tone]?.content ?? theme.colors.sectionContent};
  font-family: ${({ theme }) => theme.font.family.text};
  font-weight: ${({ theme }) => theme.font.weight.text};
  text-transform: ${({ theme }) => theme.font.transform.text};
  letter-spacing: ${({ theme }) => theme.font.spacing};
  border-radius: ${({ theme }) => theme.border.radius};
  box-shadow: ${({ theme }) => theme.shadows.notification};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.offsets.elementContent};
  position: relative;

  h4 {
    margin: 0;
    font-size: ${({ theme }) => theme.font.sizes.regular};
  }

  p {
    margin: 0;
    font-size: ${({ theme }) => theme.font.sizes.small};
    opacity: 0.8;
  }

  .close-btn {
    position: absolute;
    top: ${({ theme }) => theme.offsets.elementContent};
    right: ${({ theme }) => theme.offsets.elementContent};
  }
`;
