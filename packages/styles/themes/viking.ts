import type { ThemeInterface } from './types';
import baseTheme from './baseTheme';

// The viking silhouette, shared by the entity shape and the imprint fragment
// (the imprint is computed from the theme's own values, README §5.4).
const vikingShape =
    'polygon(0% 1.5%, 25% 0%, 55% 2%, 80% 0.5%, 100% 1.5%, 100% 98.5%, 85% 100%, 50% 98%, 20% 100%, 0% 98.5%)';

// The viking accent: the primary action and the engraved imprint outline.
const vikingHighlighted = '#30d5c8';

// Border thickness shared by every viking surface and the imprint outline.
const vikingBorderSize = '1px';

// What a viking surface imprints on itself: a thin accent outline near the
// edge, clipped to the same silhouette. `inset: 2px` keeps the line just inside
// the ragged edge; opacity 0.2 makes it an engraved hint, not a second border.
const vikingImprint = (() =>
    `content: ''; position: absolute; inset: 2px; pointer-events: none; border: ${vikingBorderSize} solid ${vikingHighlighted}; opacity: 0.2; clip-path: ${vikingShape};`)();

const viking = {
    theme: 'viking',

    fontFamily: '"Cinzel", serif',
    borderRadius: 0,
    zIndex: {
        content: 1,
        alert: 100,
        animatedElements: 10,
    },
    border: {
        radius: '0',
        size: vikingBorderSize,
    },
    shadows: {
        // Shown by zone of application (README §5.2); the `small/medium/large`
        // scale is gone — a shadow is named after where it is applied.
        section: '0 2px 4px rgba(0,0,0,0.3)',
        notification: '0 8px 16px rgba(0,0,0,0.5)',
        // Text glow derived from `colors.highlighted` (#30d5c8 → rgb(48,213,200)).
        content: '0 0 8px rgba(48, 213, 200, 0.45)',
    },

    animation: {
        speed: {
            fast: '0.2s',
            normal: '0.3s',
            slow: '0.4s',
            pulse: '2s',
        },
        easing: {
            // Viking components settle on `ease` for state transitions.
            standard: 'ease',
            inOut: 'ease-in-out',
            out: 'ease-out',
            linear: 'linear',
            spring: 'cubic-bezier(0.175, 0.885, 0.32, 1.275)',
        },
    },

    colors: {
        section: '#182022',
        sectionContent: '#ecf0f1',
        overlay: '#0b0e0f',
        overlayActive: '#1c2629',
        highlighted: vikingHighlighted,
        highlightedContent: '#081a18',
        disabled: '#374b4e',
        disabledContent: '#5a7377',

        warningBackground: '#3e2723',
        warningContent: '#ffccbc',
        errorBackground: '#3b1010',
        errorContent: '#ffb3b3',
        successBackground: '#0a2e18',
        successContent: '#a3e4b3',

        labelBackground: '#2c3e50',
        labelContent: '#bdc3c7',
        overlayBackground: 'rgba(0, 0, 0, 0.7)',
    },

    effects: {
        texture: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.65' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)' opacity='0.08'/%3E%3C/svg%3E")`,

        glow: {
            soft: '0 0 10px rgba(48, 213, 200, 0.2)',
            medium: '0 0 15px rgba(48, 213, 200, 0.5), 0 0 30px rgba(48, 213, 200, 0.2)',
            strong: '0 0 20px rgba(48, 213, 200, 0.8), 0 0 40px rgba(0, 255, 127, 0.4)',
            small: '0 0 5px rgba(48, 213, 200, 0.15)',
        },
        depth: {
            inner: {
                soft: 'inset 1px 1px 2px rgba(0,0,0,0.6), inset -0.5px -0.5px 1px rgba(255,255,255,0.05)',
                medium: 'inset 2px 2px 8px rgba(0,0,0,0.85), inset -1px -1px 2px rgba(255,255,255,0.08)',
                strong: 'inset 4px 4px 12px rgba(0,0,0,0.95), inset -1px -1px 2px rgba(255,255,255,0.05)',
            },
            outer: {
                soft: '0 5px 15px rgba(0,0,0,0.6)',
                medium: '0 15px 35px rgba(0,0,0,0.8), 0 0 0 1px rgba(48, 213, 200, 0.1)',
                strong: '0 25px 50px rgba(0,0,0,1.0), 0 0 0 1px rgba(48, 213, 200, 0.2)',
            },
        },
        interaction: {
            hover: `
        transform: translateY(-2px);
        filter: brightness(1.15);
        box-shadow: 0 10px 20px -5px rgba(48, 213, 200, 0.2);
      `,
            active: `
        /* Pressed-in look lives ONLY on the active state: the plate sinks by
           1px and darkens while the inset shadow reads as a cavity. */
        transform: translateY(1px);
        filter: brightness(0.9);
        box-shadow: inset 1px 1px 2px rgba(0,0,0,0.6), inset -0.5px -0.5px 1px rgba(255,255,255,0.05), 0 2px 10px -5px rgba(0,0,0,0.6);
      `,
            focus: `
        outline: 2px solid rgba(48, 213, 200, 0.8);
        outline-offset: 2px;
      `,
            disabled: `
        opacity: 0.45;
        filter: grayscale(0.6);
        cursor: not-allowed;
      `,
        },
    },

    geometry: {
        shape: vikingShape,
        // The engraved accent outline, built from this theme's own silhouette,
        // accent and border values above.
        imprint: vikingImprint,
    },

    font: {
        // Roles only: a code surface is a zone theme, not a `code` family.
        family: {
            text: '"Cinzel", serif',
            title: '"Cinzel", serif',
        },
        // Cinzel reads as carved stone — heavy and uppercase in both roles.
        weight: {
            text: '700',
            title: '700',
        },
        transform: {
            text: 'uppercase',
            title: 'uppercase',
        },
        sizes: baseTheme.font.sizes,
        spacing: 'normal',
    },

    variables: baseTheme.variables,
    screens: baseTheme.screens,
    offsets: baseTheme.offsets,
    elements: baseTheme.elements,
} satisfies ThemeInterface;

export default viking;
