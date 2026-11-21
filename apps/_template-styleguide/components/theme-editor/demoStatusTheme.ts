import { liquidGlass, viking } from '@md/styles';
import type { StatusPair, ThemeInterface } from '@md/styles/types';

/**
 * The styleguide's status vocabulary — PER THEME.
 *
 * Statuses are application-owned data (README §2, §3.4): `@md/styles` ships no
 * status name at all. A theme is a complete design context, so each demo theme
 * carries ITS OWN map, built from that theme's own legacy palette values in
 * `packages/styles/themes/{viking,liquidGlass}.ts` — never one global map
 * injected into every theme.
 *
 * The two sets are deliberately different (liquidGlass adds `ok`/`error`/
 * `pending`), so a key that is legal in one theme is a TypeScript error in the
 * other (see `types/status-typing.test.tsx`).
 */

/** Status keys the viking theme declares. */
export type VikingStatus =
  | 'approval'
  | 'success'
  | 'failed'
  | 'negative'
  | 'neutral'
  | 'positive'
  | 'warning'
  | 'help';

/** Status keys the liquidGlass theme declares (includes its own trio). */
export type LiquidGlassStatus =
  | 'ok'
  | 'error'
  | 'pending'
  | 'approval'
  | 'success'
  | 'failed'
  | 'negative'
  | 'neutral'
  | 'positive'
  | 'warning'
  | 'help';

/** Application-wide union: what a zone-agnostic component accepts. */
export type StyleguideStatus = VikingStatus | LiquidGlassStatus;

/**
 * Viking status map — every pair is a reference to the viking legacy palette,
 * so the demo still renders exactly as the pre-pilot implementation did.
 */
export const vikingStatusColors: Partial<Record<VikingStatus, StatusPair>> = {
  // Badge vocabulary
  approval: { background: viking.colors.warningBackground, content: viking.colors.warningContent },
  success: { background: viking.colors.successBackground, content: viking.colors.successContent },
  failed: { background: viking.colors.errorBackground, content: viking.colors.errorContent },

  // Button tone vocabulary
  negative: { background: viking.colors.errorBackground, content: viking.colors.errorContent },
  neutral: { background: viking.colors.labelBackground, content: viking.colors.sectionContent },
  positive: { background: viking.colors.successBackground, content: viking.colors.successContent },
  warning: { background: viking.colors.warningBackground, content: viking.colors.warningContent },
  help: { background: viking.colors.overlayActive, content: viking.colors.sectionContent },
};

/**
 * LiquidGlass status map — same idea, the liquidGlass legacy palette.
 * `ok`/`error`/`pending` are its own vocabulary; `approval`/`success`/`failed`
 * stay so the shared styleguide Badge examples keep their status rendering.
 */
export const liquidGlassStatusColors: Partial<Record<LiquidGlassStatus, StatusPair>> = {
  // LiquidGlass-only vocabulary
  ok: { background: liquidGlass.colors.successBackground, content: liquidGlass.colors.successContent },
  error: { background: liquidGlass.colors.errorBackground, content: liquidGlass.colors.errorContent },
  pending: { background: liquidGlass.colors.warningBackground, content: liquidGlass.colors.warningContent },

  // Shared vocabulary, painted with this theme's palette
  approval: { background: liquidGlass.colors.warningBackground, content: liquidGlass.colors.warningContent },
  success: { background: liquidGlass.colors.successBackground, content: liquidGlass.colors.successContent },
  failed: { background: liquidGlass.colors.errorBackground, content: liquidGlass.colors.errorContent },
  negative: { background: liquidGlass.colors.errorBackground, content: liquidGlass.colors.errorContent },
  neutral: { background: liquidGlass.colors.labelBackground, content: liquidGlass.colors.sectionContent },
  positive: { background: liquidGlass.colors.successBackground, content: liquidGlass.colors.successContent },
  warning: { background: liquidGlass.colors.warningBackground, content: liquidGlass.colors.warningContent },
  help: { background: liquidGlass.colors.overlayActive, content: liquidGlass.colors.sectionContent },
};

/**
 * Attaches a status map to a theme WITHOUT losing the key type: the result is
 * `ThemeInterface<TKeys>`, so `StatusKeyOf` of it is exactly `TKeys`.
 */
export const withStatuses = <TStatus extends string, TKeys extends string>(
  theme: ThemeInterface<TStatus>,
  status: Partial<Record<TKeys, StatusPair>>,
): ThemeInterface<TKeys> => ({
  ...theme,
  colors: {
    ...theme.colors,
    status,
  },
});

/** The viking demo theme: viking palette + viking status keys only. */
export const vikingStatusTheme: ThemeInterface<VikingStatus> = withStatuses(
  viking,
  vikingStatusColors,
);

/** The liquidGlass demo theme: liquidGlass palette + liquidGlass status keys. */
export const liquidGlassStatusTheme: ThemeInterface<LiquidGlassStatus> = withStatuses(
  liquidGlass,
  liquidGlassStatusColors,
);

/**
 * Registry used by the styleguide `Wrapper`: each zone provider gets its OWN
 * theme (and therefore its own status map), never one global map.
 */
export const demoStatusThemes: Record<string, ThemeInterface<StyleguideStatus>> = {
  viking: vikingStatusTheme,
  liquidGlass: liquidGlassStatusTheme,
};

/** A theme without statuses, still typed for the app-wide union. */
export const withDemoStatusTheme = <TStatus extends string>(
  theme: ThemeInterface<TStatus>,
): ThemeInterface<StyleguideStatus> => withStatuses(theme, {});

