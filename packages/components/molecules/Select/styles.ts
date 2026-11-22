import styled, { css } from 'styled-components';

/** Positioning wrapper for the select control and its dropdown. */
export const Container = styled.div`
  position: relative;
`;

/**
 * The closed control: a section surface with a border drawn in the section
 * content colour — a border is visible because it is the zone's content colour
 * (wave decision В1). Read-only applies the theme's disabled state.
 */
export const SelectedValueWrapper = styled.div<{ $readOnly: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: ${({ theme }) => theme.offsets.elementContent};
  border-radius: ${({ theme }) => theme.border.radius};
  border-style: solid;
  border-width: ${({ theme }) => theme.border.size};
  border-color: ${({ theme }) => theme.colors.sectionContent};
  color: ${({ theme }) => theme.colors.sectionContent};
  background-color: ${({ theme }) => theme.colors.section};
  /*
   * effects.texture is one string per theme (README §4.1, §5.3): noise themes
   * supply a url() for background-image, glass themes supply blur() for
   * backdrop-filter. The control cannot know which theme is active, so it
   * hands the value to BOTH properties; each property keeps only the value it
   * understands and ignores the other (blur() in background-image computes to
   * none, and url() left in backdrop-filter is visually inert — verified in
   * Chromium). Both themes therefore texture the control without a name check.
   */
  background-image: ${({ theme }) => theme.effects.texture};
  backdrop-filter: ${({ theme }) => theme.effects.texture};
  clip-path: ${({ theme }) => theme.geometry.shape};
  box-shadow: ${({ theme }) => theme.shadows.section};
  cursor: ${({ $readOnly }) => ($readOnly ? 'default' : 'pointer')};
  transition: box-shadow ${({ theme }) => theme.animation.speed.fast} ${({ theme }) => theme.animation.easing.standard};

  /* The former glow collapses into one weak accent glow (wave decision В2). */
  &:hover {
    box-shadow:
      ${({ theme }) => theme.shadows.section},
      ${({ theme }) => `0 0 10px color-mix(in srgb, ${theme.colors.highlighted} 20%, transparent)`};
  }

  ${({ $readOnly, theme }) => $readOnly && css`${theme.effects.interaction.disabled}`}
`;

/**
 * The floating option list: everything above the page takes the notification
 * shadow (README §5.2); the border is the section content colour (В1).
 */
export const Dropdown = styled.ul`
  position: absolute;
  top: 100%;
  left: 0;
  width: 100%;
  border: ${({ theme }) => theme.border.size} solid ${({ theme }) => theme.colors.sectionContent};
  max-height: calc(${({ theme }) => theme.elements.form.height} * 6);
  overflow-y: auto;
  background-color: ${({ theme }) => theme.colors.section};
  /*
   * effects.texture is one string per theme (README §4.1, §5.3): noise themes
   * supply a url() for background-image, glass themes supply blur() for
   * backdrop-filter. The list cannot know which theme is active, so it hands
   * the value to BOTH properties; each property keeps only the value it
   * understands and ignores the other (blur() in background-image computes to
   * none, and url() left in backdrop-filter is visually inert — verified in
   * Chromium). Both themes therefore texture the list without a name check.
   */
  background-image: ${({ theme }) => theme.effects.texture};
  backdrop-filter: ${({ theme }) => theme.effects.texture};
  list-style-type: none;
  padding: 0;
  margin: 0;
  margin-top: ${({ theme }) => theme.offsets.betweenElements};
  border-radius: ${({ theme }) => theme.border.radius};
  box-shadow: ${({ theme }) => theme.shadows.notification};
  z-index: ${({ theme }) => theme.zIndex.alert};
`;

/** One option row: the highlighted pair when active, otherwise the section pair. */
export const DropdownItem = styled.li<{ $highlighted: boolean }>`
  padding: ${({ theme }) => theme.offsets.elementContent};
  background-color: ${({ $highlighted, theme }) =>
    $highlighted ? theme.colors.highlighted : theme.colors.section};
  color: ${({ $highlighted, theme }) =>
    $highlighted ? theme.colors.highlightedContent : theme.colors.sectionContent};
  font-size: ${({ theme }) => theme.font.sizes.regular};
  cursor: pointer;

  &:hover {
    background-color: ${({ theme }) => theme.colors.highlighted};
    color: ${({ theme }) => theme.colors.highlightedContent};
  }
`;

/** The trailing icon cluster; icons are glyphs, so they use section content. */
export const IconsContainer = styled.div`
  color: ${({ theme }) => theme.colors.sectionContent};
  display: flex;
  gap: ${({ theme }) => theme.offsets.betweenElements};
  padding-left: ${({ theme }) => theme.offsets.betweenElements};
`;

/** Empty-state row shown when no option matches the search term. */
export const NoOptions = styled.li`
  padding: ${({ theme }) => theme.offsets.elementContent};
  color: ${({ theme }) => theme.colors.sectionContent};
`;

/** Clear-selection button; its glyph is section content. */
export const ClearButton = styled.button<{ $readOnly: boolean }>`
  background: none;
  border: none;
  cursor: ${({ $readOnly }) => ($readOnly ? 'default' : 'pointer')};
  margin-left: ${({ theme }) => theme.offsets.betweenElements};
  font-size: ${({ theme }) => theme.font.sizes.regular};
  color: ${({ theme }) => theme.colors.sectionContent};
`;

/** Vertical divider between the clear button and the chevron (a border, so the
 *  section content colour is legal here — wave decision В1). */
export const Separator = styled.div`
  width: 0;
  border-left: ${({ theme }) => theme.border.size} solid ${({ theme }) => theme.colors.sectionContent};
  margin-bottom: ${({ theme }) => theme.offsets.betweenElements};
  margin-top: ${({ theme }) => theme.offsets.betweenElements};
  box-sizing: border-box;
`;

/** Placeholder text shown when no value is selected. */
export const Placeholder = styled.span`
  color: ${({ theme }) => theme.colors.sectionContent};
`;
