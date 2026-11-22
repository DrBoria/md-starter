import { viking } from '@md/styles';
import type { StatusPair, ThemeInterface } from '@md/styles/types';

/**
 * The keystone admin's status vocabulary, painted on the viking palette.
 *
 * Statuses are application-owned data (README §2, §3.4): `@md/styles` ships no
 * status name at all, and the admin previously ran on the bare `viking` theme
 * with no map — StatusLabel/Badge/Button tones fell back to the plain section
 * pair. This file gives the admin its own map so `tone="negative"`,
 * toast tones (`positive`, `negative`) and any future status key render their
 * real colours.
 *
 * The values mirror the viking legacy palette exactly (the same mapping the
 * styleguide demo uses in
 * `apps/_template-styleguide/components/theme-editor/demoStatusTheme.ts`), so
 * nothing changes visually except that statuses are now actually painted.
 * The map lives in the APP, never in `@md/styles` (§3.4).
 */

/** Status keys the keystone admin declares. */
export type KeystoneStatus =
  | 'approval'
  | 'success'
  | 'failed'
  | 'negative'
  | 'neutral'
  | 'positive'
  | 'warning'
  | 'help';

/** Viking palette, keystone vocabulary. */
export const keystoneStatusColors: Partial<Record<KeystoneStatus, StatusPair>> = {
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
 * Attaches the status map to the viking theme WITHOUT losing the key type: the
 * result is `ThemeInterface<KeystoneStatus>`, so `StatusKeyOf` of it is exactly
 * the keys above.
 */
export const vikingStatusTheme: ThemeInterface<KeystoneStatus> = {
  ...viking,
  colors: {
    ...viking.colors,
    status: keystoneStatusColors,
  },
};
