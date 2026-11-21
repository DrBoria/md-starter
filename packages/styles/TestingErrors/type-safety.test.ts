/**
 * NEGATIVE TYPE PROOF for the theme STRUCTURE (README §5.6).
 *
 * TypeScript checks which FIELDS a theme has and which status KEYS are legal;
 * it does not judge CSS VALUES — that is the architecture linter's generic
 * resolver (`proper-css-values`). This file therefore proves only the shape:
 * a missing `geometry.shape`, a legacy silhouette field, the texture slot
 * object, a missing interaction state and an unknown status key.
 *
 * Every `@ts-expect-error` below fails the build when it becomes unused
 * (TS2578), so the file is the proof that the checks work. The TestingErrors
 * folder is the ONLY place where `@ts-expect-error` is allowed (ESLint exempts
 * that folder); everywhere else it stays a lint error.
 */
import baseTheme from '../themes/baseTheme';
import type { ThemeInterface } from '../themes/types';

/** A theme narrowed to its own status vocabulary. */
type NarrowTheme = ThemeInterface<'ok' | 'pending'>;

const acceptsTheme = (theme: ThemeInterface): ThemeInterface => theme;
const acceptsNarrow = (theme: NarrowTheme): NarrowTheme => theme;

/** (a) A valid theme compiles. */
export const validTheme: ThemeInterface = {
    ...baseTheme,
    colors: {
        ...baseTheme.colors,
        section: '#ffffff',
    },
};

/** (b) The silhouette field is required. */
acceptsTheme({
    ...baseTheme,
    // @ts-expect-error - geometry.shape is required (README §5.4)
    geometry: {},
});

/** (c) The legacy silhouette fields are gone. */
// @ts-expect-error - geometry.cut is not part of the contract
export const legacyCut = baseTheme.geometry.cut;

/** (d) Texture is ONE string value, not two application slots. */
acceptsTheme({
    ...baseTheme,
    effects: {
        ...baseTheme.effects,
        // @ts-expect-error - texture holds a single CSS string (README §5.3)
        texture: { backgroundImage: 'none', backdropFilter: 'none' },
    },
});

/** (e) The full interaction state set is required. */
acceptsTheme({
    ...baseTheme,
    effects: {
        ...baseTheme.effects,
        // @ts-expect-error - hover/active/focus/disabled are all required
        interaction: { hover: '', active: '', focus: '' },
    },
});

/** (f) The section colour is required. */
acceptsTheme({
    ...baseTheme,
    // @ts-expect-error - colors.section is required
    colors: { ...baseTheme.colors, section: undefined },
});

/** (g) A status key outside the narrowed vocabulary is a compile error. */
export const badStatusKey: NonNullable<NarrowTheme['colors']['status']> = {
    // @ts-expect-error - 'error' is not a key of this theme's status map
    error: { background: '#000000', content: '#ffffff' },
};

/** (h) A declared status key compiles. */
export const validStatusMap: NonNullable<NarrowTheme['colors']['status']> = {
    ok: { background: '#000000', content: '#ffffff' },
};

/** (i) A narrowed theme accepts its own keys. */
export const narrowed: NarrowTheme = {
    ...baseTheme,
    colors: {
        ...baseTheme.colors,
        status: { pending: { background: '#000000', content: '#ffffff' } },
    },
};

/** Accepts are referenced so the compiler keeps their call sites. */
export const kept = [acceptsNarrow(narrowed)];
