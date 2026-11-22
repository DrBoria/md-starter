import styled, { css, keyframes } from "styled-components";
import { withSpaceBetween } from '@md/styles';

// --- Animations ---
/** Backdrop fade-in while the modal opens. Timing is the modal's own anatomy. */
export const fadeIn = keyframes`
  from { opacity: 0; }
  to { opacity: 1; }
`;

/** Backdrop fade-out while the modal closes. */
export const fadeOut = keyframes`
  from { opacity: 1; }
  to { opacity: 0; }
`;

/** Centred modal entering: grows from 70% while fading in. */
export const centerZoomIn = keyframes`
  from { transform: translate(-50%, -50%) scale(0.7); opacity: 0; }
  to { transform: translate(-50%, -50%) scale(1); opacity: 1; }
`;

/** Centred modal leaving: shrinks to 70% while fading out. */
export const centerZoomOut = keyframes`
  from { transform: translate(-50%, -50%) scale(1); opacity: 1; }
  to { transform: translate(-50%, -50%) scale(0.7); opacity: 0; }
`;

/** Full-screen modal entering: overshoots at 80% then settles at scale 1. */
export const expandAnimation = keyframes`
  0% { opacity: 0; transform: translate(-50%, -50%) scale(0.5); }
  80% { opacity: 1; transform: translate(-50%, -50%) scale(1.05); }
  100% { opacity: 1; transform: translate(-50%, -50%) scale(1); }
`;

/** Full-screen modal leaving: the mirror of `expandAnimation`. */
export const collapseAnimation = keyframes`
  0% { opacity: 1; transform: translate(-50%, -50%) scale(1); }
  40% { opacity: 1; transform: translate(-50%, -50%) scale(1.05); }
  100% { opacity: 0; transform: translate(-50%, -50%) scale(0.5); }
`;

/** Full-screen sheet size: the theme's modal box plus section padding. */
const fullScreenSize = css`
  width: ${({ theme }) => theme.elements.modal.width};
  height: ${({ theme }) => theme.elements.modal.height};
  padding: ${({ theme }) => theme.offsets.section};
`;

/** Centred dialog size: a form-wide sheet capped by the modal height. */
const dialogSize = css`
  min-width: ${({ theme }) => theme.elements.form.minWidth};
  max-height: ${({ theme }) => theme.elements.modal.height};
  padding: ${withSpaceBetween};
`;

// --- Shared Components ---

/**
 * The backdrop that dims the page under a modal. It is the ONE `overlay`
 * entity of the contract (README §3.3): the former `overlayBackground` token
 * was the same zone under a second name and is gone (§5.1).
 */
export const Overlay = styled.div<{ $isClosing: boolean }>`
  position: fixed;
  inset: 0;
  background-color: ${({ theme }) => theme.colors.overlay};
  cursor: pointer;
  z-index: 999;
  animation: ${({ $isClosing }) => $isClosing ? fadeOut : fadeIn} 0.2s forwards;
`;

/**
 * The modal surface. It floats ABOVE the page, so it takes the `notification`
 * shadow (README §5.2); the surface/content come from the `section` pair, the
 * outline from the `section` content colour (a border is the zone's outline,
 * §4.1). The silhouette, radius and texture are theme data, so viking keeps
 * its cut corners and glass its blur without a theme-name gate (§6).
 */
export const ModalContainer = styled.div<{ $isClosing: boolean, $fullScreen?: boolean }>`
  position: fixed;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  background-color: ${({ theme }) => theme.colors.section};
  /*
   * effects.texture is one string per theme (README §4.1, §5.3): a noise theme
   * supplies a url() for background-image, a glass theme supplies blur() for
   * backdrop-filter. The modal cannot know which theme is active, so it hands
   * the value to BOTH properties; each property keeps only the value it
   * understands and ignores the other (blur() in background-image computes to
   * none, and url() left in backdrop-filter is visually inert — verified in
   * Chromium). Both themes therefore texture the surface without a name check.
   */
  background-image: ${({ theme }) => theme.effects.texture};
  backdrop-filter: ${({ theme }) => theme.effects.texture};
  color: ${({ theme }) => theme.colors.sectionContent};

  /* Size logic: the sheet or the centred dialog, chosen by $fullScreen. */
  ${({ $fullScreen }) => ($fullScreen ? fullScreenSize : dialogSize)}

  /* Surface geometry: complete lengths and the theme silhouette (README §5.4). */
  border: ${({ theme }) => theme.border.size} solid ${({ theme }) => theme.colors.sectionContent};
  border-radius: ${({ theme }) => theme.border.radius};
  clip-path: ${({ theme }) => theme.geometry.shape};
  box-shadow: ${({ theme }) => theme.shadows.notification};
  z-index: 1000;

  /* Animations */
  ${({ $isClosing, $fullScreen }) => {
    if ($fullScreen) {
      /* A full-screen sheet expands/collapses over a slower, symmetric curve. */
      return css`animation: ${$isClosing ? collapseAnimation : expandAnimation} 0.3s ease-in-out forwards;`;
    } else {
      /* A centred dialog zooms in/out over the fast curve. */
      return css`animation: ${$isClosing ? centerZoomOut : centerZoomIn} 0.2s forwards;`;
    }
  }}
`;

/** Pure layout shell inside the modal surface: inherits the surface radius. */
export const StyledModal = styled.div`
  background: transparent;
  border-radius: inherit;
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
`;

/** Scrollable content column of the modal: layout spacing only. */
export const ModalContentContainer = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: ${({ theme }) => theme.offsets.betweenElements};
  padding: ${({ theme }) => theme.offsets.elementContent};
  flex: 1;
  overflow: auto;
`;

/**
 * The close control sits on the overlay layer, so it borrows the `overlay`
 * entity; its hover is the theme's interaction state (README §4.3), not a
 * stored `overlayActive` colour. The radius is the theme's icon radius.
 */
export const CloseButton = styled.div`
  position: absolute;
  top: ${({ theme }) => theme.offsets.elementContent};
  right: ${({ theme }) => theme.offsets.elementContent};
  cursor: pointer;
  z-index: 1001;
  display: flex;
  align-items: center;
  justify-content: center;
  width: ${({ theme }) => theme.elements.icons.width};
  height: ${({ theme }) => theme.elements.icons.height};
  background: ${({ theme }) => theme.colors.overlay};
  border-radius: ${({ theme }) => theme.elements.icons.radius};
  transition: all ${({ theme }) => theme.animation.speed.fast} ${({ theme }) => theme.animation.easing.standard};

  &:hover {
    ${({ theme }) => theme.effects.interaction.hover}
  }
`;
