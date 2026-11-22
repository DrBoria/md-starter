import styled, { css, keyframes } from "styled-components";

/**
 * The settle-in animation of a tooltip: the bubble fades in and slides up by
 * its own height. Geometry only — duration and easing are theme motion data
 * (README §4.3), so viking and glass keep their own rhythm without a gate.
 */
const fadeIn = keyframes`
  from { opacity: 0; transform: translate(-50%, 100%); }
  to { opacity: 1; transform: translate(-50%, 0); }
`;

/*
 * Top placement: the bubble sits above the anchor, one content gap away.
 */
const anchorTop = css`
  bottom: 100%;
  margin-bottom: ${({ theme }) => theme.offsets.elementContent};
`;

/*
 * Bottom placement: the bubble sits below the anchor, one content gap away.
 */
const anchorBottom = css`
  top: 100%;
  margin-top: ${({ theme }) => theme.offsets.elementContent};
`;

/**
 * The tooltip anchor: an inline box (or full-width when asked) the bubble is
 * positioned against. Pure layout, so it owns no paint.
 */
export const ToolTipContainer = styled.div<{ $fullWidth?: boolean }>`
  position: relative;
  display: inline-block;
  ${({ $fullWidth }) => ($fullWidth ? "width: 100%;" : "")}
`;

/**
 * The tooltip bubble. It is a notification surface that floats ABOVE the page,
 * so it takes the `notification` shadow (README §5.2), the `section` pair for
 * its surface and content, the accent as its outline (a border is the zone's
 * outline, README §4.1) and the theme radius. The texture is dual-attached to
 * `background-image` and `backdrop-filter` (README §5.3). The baseline painted
 * the content colour as the surface and vice versa — illegal under
 * proper-naming (README §3.1); the section pair is the closest legal reading.
 */
export const ToolTipText = styled.span<{ $position: string }>`
  visibility: hidden;
  min-width: ${({ theme }) => theme.elements.form.minWidth};
  background: ${({ theme }) => theme.colors.section};
  /*
   * effects.texture is one string per theme (README §4.1, §5.3): noise themes
   * supply a url() for background-image, glass themes supply blur() for
   * backdrop-filter. The bubble cannot know which theme is active, so it hands
   * the value to BOTH properties; each property keeps only the value it
   * understands and ignores the other (blur() in background-image computes to
   * none, and url() left in backdrop-filter is visually inert — verified in
   * Chromium). Both themes therefore texture the bubble without a name check.
   */
  background-image: ${({ theme }) => theme.effects.texture};
  backdrop-filter: ${({ theme }) => theme.effects.texture};
  color: ${({ theme }) => theme.colors.sectionContent};
  text-align: center;
  font-family: ${({ theme }) => theme.font.family.text};
  font-weight: ${({ theme }) => theme.font.weight.text};
  text-transform: ${({ theme }) => theme.font.transform.text};
  letter-spacing: ${({ theme }) => theme.font.spacing};
  border: ${({ theme }) => theme.border.size} solid ${({ theme }) => theme.colors.highlighted};
  border-radius: ${({ theme }) => theme.border.radius};
  box-shadow: ${({ theme }) => theme.shadows.notification};
  padding: ${({ theme }) => theme.offsets.elementContent};
  position: absolute;
  z-index: ${({ theme }) => theme.zIndex.alert};
  left: 50%;
  margin-left: ${({ theme }) => `calc(-${theme.elements.form.minWidth} / 2)`};
  ${({ $position }) => ($position === "top" ? anchorTop : anchorBottom)}
  opacity: 0;
  transition: opacity ${({ theme }) => theme.animation.speed.normal} ${({ theme }) => theme.animation.easing.standard};
  animation: ${fadeIn} ${({ theme }) => theme.animation.speed.fast} ${({ theme }) => theme.animation.easing.out} forwards;

  /*
   * The visible state: hovering the anchor reveals the bubble. Visibility and
   * opacity are the tooltip's own anatomy, not a theme state fragment.
   */
  ${ToolTipContainer}:hover & {
    visibility: visible;
    opacity: 1;
  }

  /*
   * The pointer glyph under the bubble: a zero-size box whose top border is
   * the accent, pointing back at the anchor. It is drawn in the same accent as
   * the bubble outline (a border is the zone's outline, README §4.1).
   */
  &::after {
    content: '';
    position: absolute;
    bottom: ${({ theme }) => theme.offsets.elementContent};
    left: 50%;
    margin-left: ${({ theme }) => theme.offsets.elementContent};
    border-width: ${({ theme }) => theme.offsets.elementContent};
    border-style: solid;
    border-color: ${({ theme }) => theme.colors.highlighted} transparent transparent transparent;
  }
`;
