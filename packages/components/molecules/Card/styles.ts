import { Link } from '@md-code/components/link';
import type { TWithBasicElementOffsets } from '@md/styles';
import { withOffsetBottom, withOffsetsRight } from '@md/styles';
import styled from 'styled-components';

/**
 * The card surface: a resting section that borrows the theme's section shadow,
 * its surface texture and its silhouette. The hover reaction is the theme's
 * `interaction.hover` fragment — the card owns no motion values of its own.
 */
export const CardContainer = styled.div<TWithBasicElementOffsets>`
  margin-right: ${withOffsetsRight};
  margin-bottom: ${withOffsetBottom};
  background-color: ${({ theme }) => theme.colors.section};
  /*
   * effects.texture is one string per theme (README §4.1, §5.3): noise themes
   * supply a url() for background-image, glass themes supply blur() for
   * backdrop-filter. The card cannot know which theme is active, so it hands
   * the value to BOTH properties; each property keeps only the value it
   * understands and ignores the other (blur() in background-image computes to
   * none, and url() left in backdrop-filter is visually inert — verified in
   * Chromium). Both themes therefore texture the card without a name check.
   */
  background-image: ${({ theme }) => theme.effects.texture};
  backdrop-filter: ${({ theme }) => theme.effects.texture};
  border-radius: ${({ theme }) => theme.border.radius};
  clip-path: ${({ theme }) => theme.geometry.shape};
  box-shadow: ${({ theme }) => theme.shadows.section};
  overflow: hidden;
  transition: all ${({ theme }) => theme.animation.speed.normal} ${({ theme }) => theme.animation.easing.standard};
  display: flex;
  flex-direction: column;
  justify-content: space-between;

  &:hover {
    ${({ theme }) => theme.effects.interaction.hover}
  }
`;

/** Full-bleed cover image of the card; layout only. */
export const Image = styled.img`
  width: 100%;
  height: auto;
  object-fit: cover;
`;

/** Padded body holding the title and description on the section surface. */
export const Content = styled.div`
  padding: ${({ theme }) => theme.offsets.elementContent};
`;

/** Card title: section content in the text family and large size. */
export const Title = styled.h3`
  font-size: ${({ theme }) => theme.font.sizes.large};
  margin-bottom: ${({ theme }) => theme.offsets.elementContent};
  font-family: ${({ theme }) => theme.font.family.text};
  color: ${({ theme }) => theme.colors.sectionContent};
`;

/** Card description text on the section surface. */
export const Description = styled.p`
  font-size: ${({ theme }) => theme.font.sizes.regular};
  color: ${({ theme }) => theme.colors.sectionContent};
  font-family: ${({ theme }) => theme.font.family.text};
  line-height: 1.5;
`;

/** Card footer strip carrying the date and the read-more link. */
export const Footer = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0 ${({ theme }) => theme.offsets.elementContent} ${({ theme }) => theme.offsets.elementContent};
  font-size: ${({ theme }) => theme.font.sizes.small};
  color: ${({ theme }) => theme.colors.sectionContent};
`;

/** The read-more link is an action, so it takes the highlighted accent colour
 *  (not section content) and is underlined on hover. */
export const ReadMore = styled(Link)`
  font-family: ${({ theme }) => theme.font.family.text};
  color: ${({ theme }) => theme.colors.highlighted};
  font-weight: bold;
  cursor: pointer;

  &:hover {
    text-decoration: underline;
  }
`;
