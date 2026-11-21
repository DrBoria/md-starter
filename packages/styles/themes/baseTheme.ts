
import border from './border';
import elements from './elements';
import font from './font';
import offsets from './offsets';
import type { ThemeInterface } from './types';
import zIndexes from './zIndexes';

const screens = {
  mobileWidth: 320,
  tabletWidth: 600,
  desktopWidth: 1600,

  mobileHeight: 640,
  tabletHeight: 720,
  desktopHeight: 980,
};

export const devices = {
  mobile: `(min-width: ${screens.mobileWidth}px)`,
  tablet: `(min-width: ${screens.tabletWidth}px)`,
  desktop: `(min-width: ${screens.desktopWidth}px)`,
};

export const getZIndex = (name: keyof typeof zIndexes) => zIndexes[name];

const base = {
  theme: 'base',

  fontFamily: 'sans-serif',
  borderRadius: 0,
  zIndex: zIndexes,
  border: {
    radius: 'var(--border-radius)',
    size: 'var(--border-size)',
  },
  shadows: {
    // Shown by zone of application (README §5.2); the `small/medium/large`
    // scale is gone — a shadow is named after where it is applied.
    section: '0 2px 4px rgba(0,0,0,0.1)',
    notification: '0 8px 16px rgba(0,0,0,0.2)',
    content: '0 1px 2px rgba(0,0,0,0.3)',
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
  font: {
    // Roles only (text/title); a code surface is a zone theme whose `text`
    // role is monospace, so there is no `code` family here (README §5.5).
    family: {
      ...font.family,
    },
    // Abstract default: plain body weight for text, bold headings, no casing.
    weight: {
      text: '400',
      title: '700',
    },
    transform: {
      text: 'none',
      title: 'none',
    },
    sizes: {
      small: "0.875rem",
      regular: "1rem",
      large: "1.25rem",
    },
    spacing: '0.1em',
  },

  elements,

  offsets: {
    page: 'var(--page-offset)',
    section: 'var(--offset-section)',
    betweenElements: 'var(--offset-between-elements)',
    elementContent: 'var(--offset-element-content)',
  },

  colors: {
    section: '#fff',
    sectionContent: '#000',
    overlay: 'rgba(0,0,0,0.1)',
    overlayActive: 'rgba(0,0,0,0.2)',
    highlighted: '#00f',
    highlightedContent: '#fff',
    disabled: '#ccc',
    disabledContent: '#999',

    // Abstract default: `styles` owns no status key, the app fills the map.
    status: {},

    warningBackground: '#fff',
    warningContent: '#000',
    errorBackground: '#fff',
    errorContent: '#000',
    successBackground: '#fff',
    successContent: '#000',

    labelBackground: '#eee',
    labelContent: '#333',
    overlayBackground: 'rgba(0,0,0,0.5)',
  },

  screens: {
    mobile: {
      device: `(min-width: ${screens.mobileWidth}px)`,
      height: screens.mobileHeight,
      width: screens.mobileWidth,
    },
    tablet: {
      device: `(min-width: ${screens.tabletWidth}px)`,
      height: screens.tabletHeight,
      width: screens.tabletWidth,
    },
    desktop: {
      device: `(min-width: ${screens.desktopWidth}px)`,
      height: screens.desktopHeight,
      width: screens.desktopWidth,
    },
  },

  effects: {
    texture: 'none',

    glow: { soft: 'none', medium: 'none', strong: 'none', small: 'none' },
    depth: {
      inner: { soft: 'none', medium: 'none', strong: 'none' },
      outer: { soft: 'none', medium: 'none', strong: 'none' },
    },
    interaction: {
      hover: '',
      active: '',
      focus: '',
      disabled: 'opacity: 0.5; cursor: not-allowed',
    },
  },

  geometry: {
    shape: 'none',
    // The abstract default leaves no imprint: an empty fragment attaches
    // nothing to ::before/::after (README §5.4).
    imprint: '',
  },

  variables: {
    border,
    header: {
      height: {
        mobile: 75,
        tablet: 100,
        desktop: 100,
      },
    },

    offsets: {
      ...offsets,
    },
  },
} satisfies ThemeInterface;

export default base;
