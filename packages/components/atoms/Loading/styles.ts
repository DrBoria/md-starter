import styled, { css, keyframes } from 'styled-components';
import Image from "next-image-export-optimizer";

/**
 * The spinner rotation. The angle is geometry, not a theme value; the duration
 * and easing are read from the theme's motion rhythm (README §4.3).
 */
const rotate = keyframes`
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
`;

/**
 * The leave transition: the overlay fades out before it is made inert.
 */
const fadeOut = keyframes`
  0% { opacity: 0.9; }
  100% { opacity: 0; }
`;

/**
 * The enter transition: the overlay fades in over the loading area.
 */
const fadeIn = keyframes`
  0% { opacity: 0; }
  100% { opacity: 0.9; }
`;

/*
 * The visible overlay state, timed by the theme's fast speed on a linear ramp.
 */
export const fadeInAnimation = css`
   animation: ${fadeIn} ${({ theme }) => theme.animation.speed.fast} ${({ theme }) => theme.animation.easing.linear} forwards;
`;

/*
 * The hidden overlay state, timed by the theme's fast speed on a linear ramp.
 */
export const fadeOutAnimation = css`
   animation: ${fadeOut} ${({ theme }) => theme.animation.speed.fast} ${({ theme }) => theme.animation.easing.linear} forwards;
`;

/*
 * The hidden overlay state: it fades out and stops taking pointer events.
 */
const hiddenState = css`
  ${fadeOutAnimation}
  pointer-events: none;
`;

/*
 * The visible overlay state: it fades in over the loading area.
 */
const visibleState = css`
  ${fadeInAnimation}
`;

/**
 * The loading overlay: the contract's overlay layer over the whole loading
 * area, above animated content, fading in and out with the theme's motion
 * rhythm. Visibility is the component's own anatomy, not a theme state.
 */
export const LoadingWrapper = styled.div<{ $hidden: boolean }>`
    display: flex;
    justify-content: center;
    align-items: center;
    position: absolute;
    inset: 0;
    opacity: 0;
    z-index: ${({ theme }) => theme.zIndex.animatedElements};
    background: ${({ theme }) => theme.colors.overlay};

    ${({ $hidden }) => ($hidden ? hiddenState : visibleState)}
`;

/*
 * The small spinner box: exactly one shared icon element.
 */
const smallBox = css`
  width: ${({ theme }) => theme.elements.icons.width};
  height: ${({ theme }) => theme.elements.icons.height};
`;

/*
 * The medium spinner box: one and a half icon elements.
 */
const mediumBox = css`
  width: calc(${({ theme }) => theme.elements.icons.width} * 1.5);
  height: calc(${({ theme }) => theme.elements.icons.height} * 1.5);
`;

/*
 * The large spinner box: three icon elements.
 */
const largeBox = css`
  width: calc(${({ theme }) => theme.elements.icons.width} * 3);
  height: calc(${({ theme }) => theme.elements.icons.height} * 3);
`;

/**
 * The spinner box: sized from the shared icon element (with the large step on
 * the same element), and painting the spinner in the accent — a drop-shadow
 * derived from `colors.highlighted` (README §5.3: a glow is derived from the
 * accent, never a stored scale). Rotation is the spinner's own animation; its
 * duration is the theme's pulse rhythm.
 */
export const LoaderContainer = styled.div<{ $size?: 'small' | 'medium' | 'large' }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;

  /* The size steps: the shared icon element, scaled for larger spinners. */
  ${({ $size }) => {
    switch ($size) {
      case 'small': return smallBox;
      case 'large': return largeBox;
      default: return mediumBox;
    }
  }}

  /*
   * The spinner glyph: a monochrome image, so the accent reaches it as a glow
   * derived from the highlighted colour at a length taken from the rhythm.
   */
  img, svg {
    filter: drop-shadow(
      0 0 calc(${({ theme }) => theme.offsets.elementContent} / 2)
      ${({ theme }) => theme.colors.highlighted}
    );
    animation: ${rotate} ${({ theme }) => theme.animation.speed.pulse}
      ${({ theme }) => theme.animation.easing.linear} infinite;
  }
`;

/**
 * The spinner image itself: it fills the spinner box; the box owns the motion.
 */
export const StyledLoaderImage = styled(Image)`
  width: 100%;
  height: 100%;
`;
