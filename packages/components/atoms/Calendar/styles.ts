import styled from 'styled-components';

/**
 * The calendar grid. It is a section surface: the section pair paints it, the
 * theme radius and a muted 25% content outline (the Phase 4a muted rule — the
 * legacy `disabled` grey is gone, README §5.1) close it, and the theme texture
 * is dual-attached to `background-image` and `backdrop-filter` (README §5.3).
 * The viking cell rules live on the cells themselves, not on the grid, so
 * every theme uses one shared grid block.
 */
export const CalendarGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: ${({ theme }) => theme.offsets.elementContent};
  padding: ${({ theme }) => theme.offsets.elementContent};
  background: ${({ theme }) => theme.colors.section};
  /*
   * effects.texture is one string per theme (README §4.1, §5.3): noise themes
   * supply a url() for background-image, glass themes supply blur() for
   * backdrop-filter. The grid cannot know which theme is active, so it hands
   * the value to BOTH properties; each property keeps only the value it
   * understands and ignores the other (blur() in background-image computes to
   * none, and url() left in backdrop-filter is visually inert — verified in
   * Chromium). Both themes therefore texture the grid without a name check.
   */
  background-image: ${({ theme }) => theme.effects.texture};
  backdrop-filter: ${({ theme }) => theme.effects.texture};
  border: ${({ theme }) => theme.border.size} solid
    color-mix(in srgb, ${({ theme }) => theme.colors.sectionContent} 25%, transparent);
  border-radius: ${({ theme }) => theme.border.radius};

  /*
   * A weekday header: a centred label on the section surface, closed by an
   * accent rule. Its family and casing are the theme's text role.
   */
  .header-cell {
     display: flex;
     align-items: center;
     justify-content: center;
     padding: ${({ theme }) => theme.offsets.elementContent};
     background-color: ${({ theme }) => theme.colors.section};
     color: ${({ theme }) => theme.colors.sectionContent};
     font-family: ${({ theme }) => theme.font.family.text};
     font-weight: ${({ theme }) => theme.font.weight.text};
     text-transform: ${({ theme }) => theme.font.transform.text};
     border-bottom: ${({ theme }) => theme.border.size} solid ${({ theme }) => theme.colors.highlighted};
  }

  /*
   * A day cell: a square muted-outlined tile on the section surface. The
   * hover state may invert to the accent pair (state selectors are exempt from
   * proper-naming, README §4.3) and carries a derived accent glow (README
   * §5.3). Previous-month days recede through opacity over the content colour.
   */
  .day-cell {
     display: flex;
     align-items: center;
     justify-content: center;
     cursor: pointer;
     width: 100%;
     aspect-ratio: 1;
     padding: ${({ theme }) => theme.offsets.elementContent};
     background-color: transparent;
     color: ${({ theme }) => theme.colors.sectionContent};
     font-family: ${({ theme }) => theme.font.family.text};
     border: ${({ theme }) => theme.border.size} solid
       color-mix(in srgb, ${({ theme }) => theme.colors.sectionContent} 25%, transparent);
     border-radius: ${({ theme }) => theme.border.radius};
     transition:
       background-color ${({ theme }) => theme.animation.speed.fast} ${({ theme }) => theme.animation.easing.standard},
       color ${({ theme }) => theme.animation.speed.fast} ${({ theme }) => theme.animation.easing.standard};

     &:hover {
        background-color: ${({ theme }) => theme.colors.highlighted};
        color: ${({ theme }) => theme.colors.highlightedContent};
        box-shadow: 0 0 ${({ theme }) => theme.offsets.elementContent}
          color-mix(in srgb, ${({ theme }) => theme.colors.highlighted} 40%, transparent);
     }

     &.prev-month {
         opacity: 0.5;
     }
  }
`;
