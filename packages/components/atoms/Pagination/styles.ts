import styled from "styled-components";

/**
 * The pagination row: a centred flex line of page buttons and arrow controls.
 * It is pure layout, so it owns no paint of its own.
 */
export const PaginationContainer = styled.div`
  display: flex;
  justify-content: center;
  align-items: center;
  padding: ${({ theme }) => theme.offsets.elementContent} 0;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.offsets.elementContent};
`;

/**
 * A page button. The active page is the `highlighted` pair (surface + content,
 * README §3.3); resting buttons sit on the `overlay` layer with the content colour of
 * the section pair on them. The explicit border keeps the browser's native
 * `2px outset` from leaking — its colour is a 25% mix of the content colour,
 * the muted rule Phase 4a established (README §5.1 has no disabled grey).
 * Silhouette, texture and radius are theme data; the texture reaches both
 * `background-image` (viking noise) and `backdrop-filter` (glass blur), each
 * property keeping the value it understands (README §4.1, §5.3).
 */
export const PageNumber = styled.button<{ $active: boolean }>`
  display: flex;
  align-items: center;
  justify-content: center;
  height: ${({ theme }) => theme.elements.form.height};
  min-width: ${({ theme }) => theme.elements.form.height};
  margin: 0 ${({ theme }) => theme.offsets.elementContent};
  padding: ${({ theme }) => theme.offsets.elementContent};
  cursor: pointer;
  font-family: ${({ theme }) => theme.font.family.text};
  font-size: ${({ theme }) => theme.font.sizes.regular};
  text-transform: ${({ theme }) => theme.font.transform.text};
  font-weight: ${({ $active, theme }) => ($active ? "bold" : theme.font.weight.text)};
  background-color: ${({ $active, theme }) =>
    $active ? theme.colors.highlighted : theme.colors.overlay};
  color: ${({ $active, theme }) =>
    $active ? theme.colors.highlightedContent : theme.colors.sectionContent};
  border: ${({ theme }) => theme.border.size} solid
    color-mix(in srgb, ${({ theme }) => theme.colors.sectionContent} 25%, transparent);
  border-radius: ${({ theme }) => theme.border.radius};
  clip-path: ${({ theme }) => theme.geometry.shape};
  background-image: ${({ theme }) => theme.effects.texture};
  backdrop-filter: ${({ theme }) => theme.effects.texture};
  box-shadow: ${({ theme }) => theme.shadows.section};
  transition:
    color ${({ theme }) => theme.animation.speed.fast} ${({ theme }) => theme.animation.easing.standard},
    background-color ${({ theme }) => theme.animation.speed.fast} ${({ theme }) => theme.animation.easing.standard},
    box-shadow ${({ theme }) => theme.animation.speed.fast} ${({ theme }) => theme.animation.easing.standard};

  &:hover {
    background-color: ${({ theme }) => theme.colors.highlighted};
    color: ${({ theme }) => theme.colors.highlightedContent};
  }

  &:disabled {
    ${({ theme }) => theme.effects.interaction.disabled}
  }
`;

/**
 * The prev/next arrow buttons. Their glyph is the section content at rest and
 * the accent only in hover/disabled states (proper-naming, README §3.1); the
 * typographic role comes from the theme, so viking keeps its carved uppercase.
 */
export const ArrowButton = styled.button`
  background-color: transparent;
  color: ${({ theme }) => theme.colors.sectionContent};
  border: none;
  margin: 0 ${({ theme }) => theme.offsets.elementContent};
  padding: ${({ theme }) => theme.offsets.elementContent};
  cursor: pointer;
  font-family: ${({ theme }) => theme.font.family.text};
  font-size: ${({ theme }) => theme.font.sizes.regular};

  /* Arrow weight is component semantics: the baseline paints both arrows bold
   * under every theme, so the label weight stays bold (documented deviation). */
  font-weight: bold;
  text-transform: ${({ theme }) => theme.font.transform.text};
  letter-spacing: ${({ theme }) => theme.font.spacing};

  &:hover {
    color: ${({ theme }) => theme.colors.highlighted};
    text-shadow: ${({ theme }) => theme.shadows.content};
  }

  &:disabled {
    ${({ theme }) => theme.effects.interaction.disabled}
  }
`;

/**
 * The ellipsis between distant page ranges; it inherits the row colour and only
 * adds the rhythm gap.
 */
export const Dots = styled.span`
  margin: 0 ${({ theme }) => theme.offsets.elementContent};
  font-weight: bold;
`;
