import styled, { css } from "styled-components";
import type { TFullWidth, TWithBasicElementOffsets } from '@md/styles';
import { withFullWidth, withOffsetBottom, withOffsetsRight } from '@md/styles';

export type ContainerProps = {
  children?: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}

/*
 * The opt-out fragment: the block grows with its content but keeps the tablet
 * viewport floor computed from theme elements.
 */
const heightUnlimited = css`
  height: auto;
  min-height: ${({ theme }) => `calc(${theme.screens.tablet.height}px - ${theme.elements.header.height})`};
  max-height: unset;
`;

const WithoutHeightLimit = ($noHeightLimit?: boolean) => $noHeightLimit && heightUnlimited;

export type TSectionProps = {
  $noHeightLimit?: boolean;
} & ContainerProps;

import type { ThemeInterface } from '@md/styles';

/**
 * The basic page section: a section surface with the theme padding rhythm, the
 * resting shadow and a muted 25% content outline on its horizontal edges (the
 * Phase 4a muted rule; the legacy `disabled` grey is gone, README §5.1). The
 * texture is dual-attached: one theme string reaches `background-image` (noise
 * url()) and `backdrop-filter` (glass blur()), each keeping only its own value
 * (README §4.1, §5.3); heights come from the shared screen/header elements.
 */
export const BasicSection = styled.div<TSectionProps & { theme: ThemeInterface }>`
  padding: ${({ theme }) => theme.offsets.section};
  background-color: ${({ theme }) => theme.colors.section};
  background-image: ${({ theme }) => theme.effects.texture};
  backdrop-filter: ${({ theme }) => theme.effects.texture};
  box-shadow: ${({ theme }) => theme.shadows.section};
  border-top: ${({ theme }) => theme.border.size} solid
    color-mix(in srgb, ${({ theme }) => theme.colors.sectionContent} 25%, transparent);
  border-bottom: ${({ theme }) => theme.border.size} solid
    color-mix(in srgb, ${({ theme }) => theme.colors.sectionContent} 25%, transparent);

  @media ${({ theme }) => theme.screens.tablet.device} {
    height: ${({ theme }) => `calc(${theme.screens.tablet.height}px - ${theme.elements.header.height})`};
  }

  @media ${({ theme }) => theme.screens.desktop.device} {
    height: ${({ theme }) => `calc(${theme.screens.desktop.height}px - ${theme.elements.header.height})`};
    padding: ${({ theme }) => theme.offsets.section};
  }

  ${({ $noHeightLimit }) => WithoutHeightLimit($noHeightLimit)}
`;

/** The whole-page container: the section surface, header height reserved. */
export const PageContainer = styled.div`
  min-height: 100vh;
  padding: ${({ theme }) => theme.offsets.section};
  padding-top: ${({ theme }) => theme.elements.header.height};
  background-color: ${({ theme }) => theme.colors.section};
`;

/** A heading wrapper: full width, optional rhythm offsets. Pure layout. */
export const HeadingContainer = styled.div<TWithBasicElementOffsets & TFullWidth>`
  width: 100%;
  text-align: left;
  ${withFullWidth}
  margin-right: ${withOffsetsRight};
  margin-bottom: ${withOffsetBottom};
`;

/** A vertical stack: pure layout, no paint. */
export const Column = styled.div`
  display: flex;
  flex-direction: column;
`;

export interface ColumnsContainerProps {
  $colsRatio?: string[];
}

/** A column grid with the theme gap and optional rhythm offsets. */
export const ColumnsContainer = styled.div<ColumnsContainerProps & TWithBasicElementOffsets>`
  display: grid;
  column-gap: ${({ theme }) => theme.offsets.betweenElements};
  grid-template-rows: 1fr;
  grid-template-columns: ${({ $colsRatio = ["1fr", "1fr"] }) => $colsRatio.map((col) => `${col}`).join(" ")};
  margin-right: ${withOffsetsRight};
  margin-bottom: ${withOffsetBottom};
`;

/** A wrapping row of dashboard cards with the theme gap and section padding. */
export const DashboardCardsContainer = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.offsets.betweenElements};
  padding: ${({ theme }) => theme.offsets.section} 0;
`;

/**
 * A hover-affordance wrapper: the hovered child takes the accent pair and
 * outline. `:hover` is a state selector, so the accent is legal there
 * (README §4.3); the outline uses the theme's complete border size (README
 * §5.4 — no `px` suffix).
 */
export const FocusedContainer = styled.div`
  position: relative;

  &:hover > * {
    color: ${({ theme }) => theme.colors.highlightedContent};
    background: ${({ theme }) => theme.colors.highlighted};
    border: ${({ theme }) => theme.border.size} solid ${({ theme }) => theme.colors.highlighted};
  }
`;

/** A single-line row: centred items at the theme gap and a caller width. */
export const OneLineContainer = styled.div<{ $width?: '1/2' | '1/3' }>`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.offsets.elementContent};
  ${({ $width }) => {
    switch ($width) {
      case '1/2': return `width: 50%;`;
      case '1/3': return `flex: 1;`;
      default: return `width: 100%;`;
    }
  }}
`;

/**
 * A clickable links block. Its text reads the section content colour (the
 * baseline used an undeclared `--action-color` CSS variable no theme provides).
 */
export const LinksContainer = styled.div`
  cursor: pointer;

  div {
    cursor: pointer;
    color: ${({ theme }) => theme.colors.sectionContent};
  }
`;

/** A menu item row: the theme gap plus optional rhythm offsets. Pure layout. */
export const MenuItemContainer = styled.div<TWithBasicElementOffsets>`
  display: flex;
  gap: ${({ theme }) => theme.offsets.betweenElements};
  margin-right: ${withOffsetsRight};
  margin-bottom: ${withOffsetBottom};
`;

export type TSection = {
  $direction: 'horizontal' | 'horizontal-reversed' | 'vertical' | 'top',
  $sectionSize: 'full' | 'medium' | 'half' | 'dot-section' | 'footsteps'
};

/* The four direction layouts: flex axis choices, not theme data. */
const directionLayouts: Record<TSection['$direction'], string> = {
  horizontal: 'display: flex; align-items: center;',
  'horizontal-reversed': 'display: flex; align-items: center; flex-direction: row-reverse;',
  vertical: 'display: flex; flex-direction: column;',
  top: 'display: flex; flex-direction: column; justify-content: flex-start;',
};

/** A responsive section shell: direction and viewport height are caller layout. */
export const Section = styled.section<TSection>`
  position: relative;
  width: 100%;

  ${({ $direction }) => directionLayouts[$direction]}
  ${({ $sectionSize }) => {
    switch ($sectionSize) {
      /* The full step also raises the section above page content. */
      case 'full': return 'height: 100vh; z-index: 10;';
      /* The medium step is three quarters of the viewport. */
      case 'medium': return 'height: calc(100vh * 0.75);';
      case 'half': return 'height: 50vh;';
      case 'dot-section': return 'height: 50vh;';
      /* The footsteps shell positions itself absolutely. */
      case 'footsteps': return 'position: absolute; height: auto; overflow: initial;';
      default: return '';
    }
  }}
`;

/** A centred text column: half the viewport wide (an environment size). */
export const TextContainer = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  width: 50vw;
  margin: 0 auto;
`;
