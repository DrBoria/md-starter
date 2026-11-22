import styled from 'styled-components';

/**
 * The table grid. Header and rows are all sections of the page, so the header
 * gets no different fill: separation comes from borders drawn in the section's
 * own content colour, not from a raised surface (wave decision В3).
 */
export const Grid = styled.div<{ $colsTemplate: string }>`
  display: grid;
  grid-template-columns: ${({ $colsTemplate }) => $colsTemplate};
  width: 100%;
  background-color: ${({ theme }) => theme.colors.section};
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
  border: ${({ theme }) => theme.border.size} solid ${({ theme }) => theme.colors.sectionContent};
  border-radius: ${({ theme }) => theme.border.radius};
  box-shadow: ${({ theme }) => theme.shadows.section};
  overflow: hidden;

  /* The header sits on the same section surface; a content-colour underline
     separates it from the body (В1, В3). */
  .header-cell {
    background-color: ${({ theme }) => theme.colors.section};
    color: ${({ theme }) => theme.colors.sectionContent};
    font-family: ${({ theme }) => theme.font.family.title};
    font-weight: 600;
    text-transform: uppercase;
    font-size: ${({ theme }) => theme.font.sizes.small};
    letter-spacing: ${({ theme }) => theme.font.spacing};
    border-bottom: ${({ theme }) => theme.border.size} solid ${({ theme }) => theme.colors.sectionContent};
    padding: ${({ theme }) => theme.offsets.elementContent};
  }

  /* Each body row is separated by a content-colour rule; hover dims it with
     the overlay layer. */
  & > div:not(.header-cell) {
    border-bottom: ${({ theme }) => theme.border.size} solid ${({ theme }) => theme.colors.sectionContent};
    transition: background ${({ theme }) => theme.animation.speed.normal} ${({ theme }) => theme.animation.easing.standard};
  }

  & > div:not(.header-cell):hover {
    background-color: ${({ theme }) => theme.colors.overlay};
  }
`;

/** Footer strip holding the pagination controls and the rows-per-page select. */
export const PaginationContainer = styled.div`
  display: flex;
  justify-content: flex-end;
  padding: ${({ theme }) => theme.offsets.elementContent} 0;
  gap: ${({ theme }) => theme.offsets.elementContent};
  align-items: center;
`;
