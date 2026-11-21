import type { DefaultTheme } from 'styled-components';

/**
 * The theme contract.
 *
 * TypeScript checks the theme's STRUCTURE — which fields exist and which status
 * keys are legal — never the CSS values themselves. Every CSS-bearing field is
 * a plain `string`/`number`; whether the value it holds is legal CSS is the
 * architecture linter's job (README §5.6): its generic resolver walks a
 * declaration through `var()` and theme expressions down to the bottom and
 * validates the result per theme with the real CSS grammar. There are no
 * hand-written value lists here.
 */

/**
 * One entry of the application-owned status map: the surface colour and the
 * content colour ON that surface (README §3.4). Both are plain strings — the
 * linter resolves what they actually paint.
 */
export interface StatusPair {
    background: string;
    content: string;
}

/**
 * The status keys a given theme declares.
 *
 * A theme is a complete design context and carries its own status map
 * (README §2, §3.4), so the key set is a property of the theme type:
 * `StatusKeyOf<typeof vikingTheme>` is exactly the union of keys that theme
 * declares. A component types its `$status`/`tone` prop through this helper
 * and the consuming app narrows it by augmenting `DefaultTheme`.
 */
export type StatusKeyOf<TTheme> = TTheme extends {
    colors: { status?: infer TStatusMap };
}
    ? keyof NonNullable<TStatusMap> & string
    : string;

/**
 * The status keys declared by the consuming application's `DefaultTheme`
 * augmentation (README §3.4).
 *
 * An app narrows `DefaultTheme` once (e.g.
 * `DefaultTheme extends ThemeInterface<AppStatus>`); every component prop typed
 * through this helper then accepts exactly those keys. An app that does not
 * augment `DefaultTheme` gets the open `string` — the library default.
 */
export type ThemeStatusKeys = StatusKeyOf<DefaultTheme>;

/**
 * The theme contract. `TStatus` is the union of status keys the theme's
 * `colors.status` map may contain; it defaults to `string`, so the library
 * stays open and the consuming app may narrow it (README §3.4).
 */
export interface ThemeInterface<TStatus extends string = string> {
    /** The theme's identity (`'base'`, `'viking'`), not a CSS value. */
    theme: string;

    fontFamily: string;
    borderRadius: number | string;
    zIndex: Record<string, number>;
    border: {
        /** A COMPLETE CSS length (`'4px'`, `'0'`, `var(--border-radius)`), never a bare number (README §5.4). */
        radius: string;
        /** A COMPLETE CSS length (`'1px'`, `var(--border-size)`), never a bare number (README §5.4). */
        size: string;
    };
    shadows: {
        /** Shadow of a resting surface: card, section, control (README §5.2). */
        section: string;
        /** Everything that floats ABOVE the page: modals, toasts, tooltips, dropdowns (README §5.2). */
        notification: string;
        /** The only shadow placed on entityContent — a text-shadow: ink/blots or text glow (README §5.2). */
        content: string;
    };

    /**
     * Motion rhythm shared by every interaction (README §4.3). Values are
     * COMPLETE CSS durations/easings so a component writes them with no suffix.
     */
    animation: {
        speed: {
            /** Hover/focus transitions (~0.2s). */
            fast: string;
            /** State transitions, toggles (~0.3s). */
            normal: string;
            /** Slower state transitions (~0.4s). */
            slow: string;
            /** Looping pulse/loading durations (1.5–2s). */
            pulse: string;
        };
        easing: {
            /** The default cubic-bezier; hover/focus/state transitions. */
            standard: string;
            /** Symmetric ease-in-out. */
            inOut: string;
            /** Decelerating ease-out (entry animations). */
            out: string;
            /** Constant-rate loops (rotation, marquee). */
            linear: string;
            /** Overshooting cubic-bezier for playful springs (ghost elements). */
            spring: string;
        };
    };

    colors: {
        section: string;
        sectionContent: string;
        overlay: string;
        overlayContent?: string;
        overlayActive: string;
        highlighted: string;
        highlightedContent: string;
        disabled: string;
        disabledContent: string;

        /**
         * Application-owned statuses: an OPEN, OPTIONAL map from the consuming
         * theme's own status keys to a surface/content pair.
         * `styles` knows no key in it — the component reads
         * `colors.status?.[key]?.background ?? colors.section` and falls back to
         * the zone pair when the key is absent (README §3.4, §5.1).
         *
         * Each theme carries its own map (a theme is a complete design
         * context, README §2); `TStatus` narrows the legal keys per theme.
         */
        status?: Partial<Record<TStatus, StatusPair>>;

        warningBackground: string;
        warningContent: string;
        errorBackground: string;
        errorContent: string;
        successBackground: string;
        successContent: string;

        labelBackground: string;
        labelContent: string;
        overlayBackground: string;
    };

    effects: {
        /**
         * The surface texture of a theme, as ONE complete CSS value: a
         * `background-image` (`url(...)`, a gradient), a `backdrop-filter`
         * (`blur(...)`) or `'none'` (README §5.3). Whether the value is legal
         * for the property a component feeds it to is the linter's question
         * (README §5.6), not the type's.
         */
        texture: string;
        glow: {
            soft: string;
            medium: string;
            strong: string;
            small: string;
        };
        depth: {
            inner: {
                soft: string;
                medium: string;
                strong: string;
            };
            outer: {
                soft: string;
                medium: string;
                strong: string;
            };
        };
        interaction: {
            hover: string;
            active: string;
            focus: string;
            disabled: string;
        };
    };

    geometry: {
        /**
         * The silhouette of an entity surface (README §5.4): `'none'`,
         * `polygon(...)`, `path(...)`. The name says WHAT, not the CSS
         * mechanism that paints it.
         */
        shape: string;
        /**
         * What the object IMPRINTS on its surroundings: a ready CSS fragment a
         * component places into `::before`/`::after` (an inner outline, an
         * engraved frame). `'none'` when the theme leaves no impression
         * (README §5.4). It is theme DATA, computed from the theme's own
         * shape/colour/border values — never hardcoded in a component.
         */
        imprint: string;
    };

    font: {
        /** Font family per role. There is no `code` role: a code surface is a
         * ZONE THEME whose `text` role IS monospace (README §5.5, §6). */
        family: {
            text: string;
            title: string;
        };
        /** Font weight per role (`'400'`, `'700'`), applied where that role is painted. */
        weight: {
            text: string;
            title: string;
        };
        /** `text-transform` per role (`'none'`, `'uppercase'`, …). */
        transform: {
            text: string;
            title: string;
        };
        sizes: {
            small: string;
            regular: string;
            large: string;
        };
        spacing: string;
    };

    variables: {
        border: {
            radius: number;
            size: number;
        };
        header: {
            height: {
                mobile: number;
                tablet: number;
                desktop: number;
            };
        };
        offsets: {
            section: {
                mobile: number;
                tablet: number;
                desktop: number;
            };
            betweenElements: {
                mobile: number;
                tablet: number;
                desktop: number;
            };
            elementContent: {
                mobile: number;
                tablet: number;
                desktop: number;
            };
        };
    };
    screens: {
        // `device` is a media-query expression (`(min-width: 320px)`), not a
        // CSS value; the numbers are its inputs.
        mobile: { device: string; height: number; width: number };
        tablet: { device: string; height: number; width: number };
        desktop: { device: string; height: number; width: number };
    };
    offsets: {
        page: string;
        section: string;
        betweenElements: string;
        elementContent: string;
    };
    elements: {
        header: {
            height: string;
        };
        form: {
            height: string;
            minWidth: string;
        };
        icons: {
            height: string;
            width: string;
            radius: string;
        };
        modal: {
            width: string;
            height: string;
        };
        sidebar: {
            width: string;
        };
    };
}
