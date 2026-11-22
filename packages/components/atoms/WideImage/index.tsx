import Image from "next-image-export-optimizer";
import React from 'react';
import styled, { keyframes, css } from 'styled-components';
import type { ThemeInterface, ZIndexName } from '@md/styles';

type IWideImageProps = {
    src: string;
    alt?: string;
    width: number;
    height: number;
    priority?: boolean;
    alignment?: 'top' | 'bottom' | 'center';
    zIndex?: ZIndexName;
    blured?: boolean;
    hidden?: boolean;
    layer?: 'front' | 'back';
    onLoad?: () => void
}

/* The plain fade used by the blurred variant: opacity only. */
const fadeIn = keyframes`
  0% { opacity: 0; }
  100% { opacity: 1; }
`;

/*
 * The zoom-in entry: the image fades in while settling from the theme's
 * content offset blur and a slight overshoot (geometry, not a theme value).
 */
const fadeInZoomed = keyframes`
  0% {
    opacity: 0;
    filter: blur(${({ theme }) => theme.offsets.elementContent});
    transform: translate(-50%,-50%) scale(0.9);
  }
  100% {
    opacity: 1;
    filter: blur(0);
    transform: translate(-50%,-50%) scale(1);
  }
`;

/* The plain fade-out used when the image is hidden. */
const fadeOut = keyframes`
  0% { opacity: 1; }
  100% { opacity: 0; }
`;

/* The front layer settles from an overshoot scale. */
const zoomOutFront = keyframes`
    0% { transform: translateX(-50%) scale(3); }
    100% { transform: translateX(-50%) scale(1); }
`;

/* The back layer settles from a blurred overshoot, using the theme offset. */
const zoomOutBack = keyframes`
    0% {
        filter: blur(${({ theme }) => theme.offsets.elementContent});
        transform: translateX(-50%) scale(1.3);
    }
    100% {
        filter: blur(0);
        transform: translateX(-50%) scale(1);
    }
`;

/* The visible fade-in animation: timed by the theme's fast speed. */
export const fadeInAnimation = css`
   animation: ${fadeIn} ${({ theme }) => theme.animation.speed.fast} ${({ theme }) => theme.animation.easing.linear} forwards;
`;

/* The fade-out animation: timed by the theme's fast speed. */
export const fadeOutAnimation = css`
   animation: ${fadeOut} ${({ theme }) => theme.animation.speed.fast} ${({ theme }) => theme.animation.easing.linear} forwards;
`;

/* The zoomed entry animation: timed by the theme's fast speed. */
export const fadeInZoomedAnimation = css`
   animation: ${fadeInZoomed} ${({ theme }) => theme.animation.speed.fast} ${({ theme }) => theme.animation.easing.linear} forwards;
`;

/* The hidden image state: the leave animation, held at its end. */
const hiddenState = css`
    ${fadeOutAnimation}
    animation-duration: 2s;
    animation-fill-mode: forwards;
`;

/* The entering image state: the zoomed entry, delayed and held at its end. */
const enteringState = css`
    ${fadeInZoomedAnimation}
    animation-duration: 0.6s;
    animation-delay: 1.4s;
    animation-fill-mode: forwards;
`;

/*
 * The blurred variant: the image rests blurred by the theme's content offset
 * and scaled slightly past its frame, fading in.
 */
const bluredState = css`
    filter: blur(${({ theme }) => theme.offsets.elementContent});
    transform: translateX(-50%) scale(1.3);
    ${fadeInAnimation}
`;

/*
 * The caller's alignment choice: top, bottom (mirrored) or centred. These are
 * layout placements, not paint.
 */
const alignmentStyles: Record<NonNullable<IWideImageProps['alignment']>, string> = {
    top: 'top: 0; transform: translateX(-50%); animation: none; opacity: 1;',
    bottom: 'top: auto; bottom: 0; transform: translateX(-50%) scaleY(-1); animation: none; opacity: 1;',
    center: 'top: 50%; transform: translate(-50%, -50%);',
};

/* The caller's stacking choice: the front or back zoom-out animation. */
const layerStyles: Record<NonNullable<IWideImageProps['layer']>, string> = {
    front: `opacity: 1; animation: ${zoomOutFront}; animation-duration: 2s;`,
    back: `opacity: 1; animation: ${zoomOutBack}; animation-duration: 2s;`,
};

/**
 * The cover image: absolutely positioned, centred, covering its frame with the
 * theme radius. It sits on the animated-elements layer unless the caller names
 * another layer (every provider declares it, unlike the legacy `background`
 * layer). Entry, hide, blur, alignment and layer variants are component
 * anatomy; only the radius and motion timings are theme data.
 */
const ImageWrapper = styled(Image) <{ $layer?: 'back' | 'front'; $zIndex?: ZIndexName; $isHalfSize?: boolean; $alignment?: 'top' | 'bottom' | 'center'; $blured?: boolean; hidden?: boolean; theme: ThemeInterface }>`
    position: absolute;
    bottom: 0;
    left: 50%;
    transform: translateX(-50%);
    width: auto;
    height: auto;
    opacity: 0;
    min-height: 100%;
    min-width: 100%;
    object-fit: cover;
    border-radius: ${({ theme }) => theme.border.radius};
    z-index: ${({ theme, $zIndex }: { theme: ThemeInterface, $zIndex?: ZIndexName }) => $zIndex ? theme.zIndex[$zIndex] : theme.zIndex.animatedElements};

    ${({ hidden }) => (hidden ? hiddenState : enteringState)}
    ${({ $blured }) => ($blured ? bluredState : '')}
    ${({ $alignment }) => ($alignment ? alignmentStyles[$alignment] : '')}
    ${({ $layer }) => ($layer ? layerStyles[$layer] : '')}
`

/**
 * A full-bleed cover image with entry/hide animations, optional blur,
 * alignment and stacking layer. Pass `src`, `width` and `height`; the demo
 * defaults match the landing background image.
 */
const WideImage = React.forwardRef<HTMLImageElement, IWideImageProps>(({ src, alt = 'huge image of landscape on background', layer, hidden, width = 2040, height = 1152, priority = true, zIndex, alignment, blured, onLoad }, ref) => (
    <ImageWrapper
        src={src}
        alt={alt}
        width={width}
        height={height}
        priority={priority}
        $zIndex={zIndex}
        $alignment={alignment}
        ref={ref}
        hidden={hidden}
        $blured={blured}
        $layer={layer}
        onLoad={onLoad}
    />
));

WideImage.displayName = 'WideImage';
export default WideImage;
