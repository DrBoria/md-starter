import { liquidGlass, viking } from '@md-code/styles';
import type { StatusPair, ThemeInterface } from '@md-code/styles/types';

/**
 * The styleguide's status vocabulary — PER THEME.
 *
 * Statuses are application-owned data (README §2, §3.4): `@md-code/styles` ships no
 * status name at all. A theme is a complete design context, so each demo theme
 * carries ITS OWN map. The colour literals below are the values of the retired
 * `viking` / `liquidGlass` legacy palette fields, inlined here (those contract
 * fields are gone) — never one global map injected into every theme.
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
 * Viking status map — every pair is the value the viking legacy palette used,
 * so the demo still renders exactly as the pre-pilot implementation did.
 */
export const vikingStatusColors: Partial<Record<VikingStatus, StatusPair>> = {
  // Badge vocabulary
  approval: { background: '#3e2723', content: '#ffccbc' },
  success: { background: '#0a2e18', content: '#a3e4b3' },
  failed: { background: '#3b1010', content: '#ffb3b3' },

  // Button tone vocabulary
  negative: { background: '#3b1010', content: '#ffb3b3' },
  neutral: { background: '#2c3e50', content: '#ecf0f1' },
  positive: { background: '#0a2e18', content: '#a3e4b3' },
  warning: { background: '#3e2723', content: '#ffccbc' },
  help: { background: '#1c2629', content: '#ecf0f1' },
};

/**
 * LiquidGlass status map — same idea, the liquidGlass legacy palette values.
 * `ok`/`error`/`pending` are its own vocabulary; `approval`/`success`/`failed`
 * stay so the shared styleguide Badge examples keep their status rendering.
 */
export const liquidGlassStatusColors: Partial<Record<LiquidGlassStatus, StatusPair>> = {
  // LiquidGlass-only vocabulary
  ok: { background: '#ecfdf5', content: '#065f46' },
  error: { background: '#fef2f2', content: '#b91c1c' },
  pending: { background: '#fffbeb', content: '#92400e' },

  // Shared vocabulary, painted with this theme's palette
  approval: { background: '#fffbeb', content: '#92400e' },
  success: { background: '#ecfdf5', content: '#065f46' },
  failed: { background: '#fef2f2', content: '#b91c1c' },
  negative: { background: '#fef2f2', content: '#b91c1c' },
  neutral: { background: '#f3f4f6', content: '#1f2937' },
  positive: { background: '#ecfdf5', content: '#065f46' },
  warning: { background: '#fffbeb', content: '#92400e' },
  help: { background: 'rgba(0, 0, 0, 0.1)', content: '#1f2937' },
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

