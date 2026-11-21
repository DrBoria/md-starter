import styled from 'styled-components';

/**
 * The scroll track: a grid of one full-width column per slide, horizontally
 * scroll-snapped. Layout and scroll mechanics only.
 */
export const CarouselPage = styled.div<{ $isMobile: boolean | null, $slidsCount: number }>`
    position: relative;
    z-index: ${({ theme }) => theme.zIndex.content};
    height: 100%;
    display: grid;
    grid-template-columns: repeat(${({ $slidsCount }) => $slidsCount}, 100%);
    grid-template-rows: 1fr;
    ${({ $isMobile }) => $isMobile ? `
            overflow-x: scroll;
        ` : `
            overflow-x: hidden;
    `}
    overflow-y: hidden;
    scroll-snap-type: x mandatory;
    scrollbar-color: transparent transparent;

    /* Smooth scroll is the component's own mechanic. */
    scroll-behavior: smooth;

    &.active {
        scroll-snap-type: unset;
    }

    &::-webkit-scrollbar {
        display: none;  /* Safari and Chrome */
    }
`;

/** One slide, a snap target that lays its content out as a row. */
export const Slide = styled.div`
    scroll-snap-align: center;
    display: flex;
`;

/** The carousel viewport clipping the overflowing track. */
export const Container = styled.div`
    position: relative;
    width: 100%;
    height: 100%;
    overflow: hidden;
`;

/**
 * A side navigation arrow overlay. The glyph is painted in the section content
 * colour (the section is what sits behind it); the inactive arrow is dimmed
 * structurally, and the stroke thickness is derived from the theme's border
 * size rather than a raw pixel value.
 */
export const CarouselButton = styled.div<{ $side: 'prev' | 'next', $isActive: boolean }>`
    z-index: ${({ theme }) => theme.zIndex.alert};
    position: absolute;
    top: 50%;
    bottom: 0;
    transform: translateY(-50%);
    user-select: none;
    color: ${({ theme }) => theme.colors.sectionContent};
    opacity: ${({ $isActive }) => ($isActive ? 1 : 0.4)};

    ${({ $side, theme }) => ({
        'prev': `
            left: ${theme.offsets.section};
        `,
        'next': `
            right: ${theme.offsets.section};
            transform: translateY(-50%) scaleX(-1);
        `
    }[$side])};

    & polyline {
        fill: transparent;
        stroke-miterlimit: 10;
        stroke-width: calc(${({ theme }) => theme.border.size} * 3);
        stroke: currentColor;
        cursor: ${({ $isActive }) => ($isActive ? 'pointer' : 'default')};
    }
`;
