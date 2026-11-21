
import type { ThemeInterface } from './types';
import baseTheme from './baseTheme';

// Border thickness shared by every glass surface and the imprint frame.
const liquidGlassBorderSize = '1px';
// Corner radius of every glass surface; the imprint frame follows it.
const liquidGlassRadius = '12px';
// Glass text colour; the imprint frame traces it.
const liquidGlassSectionContent = '#1f2937';

// What a glass surface imprints on itself: a 1px frame at the very edge, in the
// content colour, following the corner radius. opacity 0.35 keeps it a subtle
// glass rim instead of a competing border (the frame is required by design).
const liquidGlassImprint = (() =>
  `content: ''; position: absolute; inset: 0; pointer-events: none; border: ${liquidGlassBorderSize} solid ${liquidGlassSectionContent}; border-radius: ${liquidGlassRadius}; opacity: 0.35;`)();

const liquidGlass = {
  theme: 'liquidGlass',

  fontFamily: '"Inter", sans-serif',
  borderRadius: 12,
  zIndex: {
    content: 1,
    alert: 100,
    animatedElements: 10,
  },
  border: {
    radius: liquidGlassRadius,
    size: liquidGlassBorderSize,
  },
  shadows: {
    // Shown by zone of application (README §5.2); the `small/medium/large`
    // scale is gone — a shadow is named after where it is applied.
    section: '0 2px 4px rgba(0,0,0,0.1)',
    notification: '0 8px 16px rgba(0,0,0,0.2)',
    // Subtle text-shadow derived from `colors.sectionContent` (#1f2937 → rgb(31,41,55)).
    content: '0 1px 2px rgba(31, 41, 55, 0.25)',
  },

  animation: {
    speed: {
      fast: '0.2s',
      normal: '0.3s',
      slow: '0.4s',
      pulse: '2s',
    },
    easing: {
      standard: 'cubic-bezier(0.4, 0, 0.2, 1)',
      inOut: 'ease-in-out',
      out: 'ease-out',
      linear: 'linear',
      spring: 'cubic-bezier(0.175, 0.885, 0.32, 1.275)',
    },
  },

  colors: {
    section: 'rgb(255 255 255 / 20%)',
    sectionContent: liquidGlassSectionContent,
    overlay: 'rgba(0, 0, 0, 0.05)',
    overlayActive: 'rgba(0, 0, 0, 0.1)',
    highlighted: '#3b82f6',
    highlightedContent: '#ffffff',
    disabled: '#9ca3af',
    disabledContent: '#6b7280',

    warningBackground: '#fffbeb',
    warningContent: '#92400e',
    errorBackground: '#fef2f2',
    errorContent: '#b91c1c',
    successBackground: '#ecfdf5',
    successContent: '#065f46',

    labelBackground: '#f3f4f6',
    labelContent: '#374151',
    overlayBackground: 'rgba(0, 0, 0, 0.5)',
  },

  effects: {
    texture: 'blur(10px)',
    glow: {
      soft: '0 0 10px rgba(59, 130, 246, 0.2)',
      medium: '0 0 20px rgba(59, 130, 246, 0.4)',
      strong: '0 0 30px rgba(59, 130, 246, 0.6)',
      small: '0 0 5px rgba(59, 130, 246, 0.15)',
    },
    depth: {
      inner: {
        soft: 'inset 0 1px 1px rgba(0,0,0,0.1), inset 0 -1px 1px rgba(255,255,255,0.8)',
        medium: 'inset 0 2px 2px rgba(0,0,0,0.1), inset 0 -2px 2px rgba(255,255,255,0.8)',
        strong: 'inset 0 4px 4px rgba(0,0,0,0.1), inset 0 -4px 4px rgba(255,255,255,0.8)',
      },
      outer: {
        soft: '0 4px 16px 0 rgba(31, 38, 135, 0.1)',
        medium: '0 8px 32px 0 rgba(31, 38, 135, 0.15)',
        strong: '0 12px 48px 0 rgba(31, 38, 135, 0.2)',
      },
    },
    interaction: {
      hover: `
    transform: translateY(-2px);
    filter: brightness(1.05);
    box-shadow: 0 10px 20px -5px rgba(0, 0, 0, 0.1);
  `,
      active: `
    transform: translateY(1px);
    filter: brightness(0.95);
    box-shadow: 0 2px 10px -5px rgba(0,0,0,0.1);
  `,
      focus: `
    outline: 2px solid rgba(59, 130, 246, 0.6);
    outline-offset: 2px;
  `,
      disabled: `
    opacity: 0.5;
    cursor: not-allowed;
  `,
    }
  },

  geometry: {
    shape: 'none',
    // The required glass frame, built from this theme's own content colour,
    // border thickness and corner radius above.
    imprint: liquidGlassImprint,
  },

  font: {
    // Roles only: a code surface is a zone theme, not a `code` family.
    family: {
      text: '"Inter", sans-serif',
      title: '"Inter", sans-serif',
    },
    // Inter stays regular-weight and sentence-case: a calm, neutral body.
    weight: {
      text: '400',
      title: '400',
    },
    transform: {
      text: 'none',
      title: 'none',
    },
    sizes: baseTheme.font.sizes,
    spacing: 'normal',
  },

  variables: baseTheme.variables,
  screens: baseTheme.screens,
  offsets: baseTheme.offsets,
  elements: baseTheme.elements,
} satisfies ThemeInterface;



export default liquidGlass;
