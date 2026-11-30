import { viking } from '@md-code/styles';
import type { StatusPair, ThemeInterface } from '@md-code/styles/types';

/**
 * The keystone admin's status vocabulary, painted on the viking palette.
 *
 * Statuses are application-owned data (README §2, §3.4): `@md-code/styles` ships no
 * status name at all, and the admin previously ran on the bare `viking` theme
 * with no map — StatusLabel/Badge/Button tones fell back to the plain section
 * pair. This file gives the admin its own map so `tone="negative"`,
 * toast tones (`positive`, `negative`) and any future status key render their
 * real colours.
 *
 * The values are the retired viking legacy palette literals, inlined below (the
 * same mapping the styleguide demo uses in
 * `apps/_template-styleguide/components/theme-editor/demoStatusTheme.ts`), so
 * nothing changes visually except that statuses are now actually painted.
 * The map lives in the APP, never in `@md-code/styles` (§3.4).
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

/**
 * Viking palette, keystone vocabulary. The literals are the values from the
 * retired viking palette (`warning/error/success`, `label`, `overlayActive`)
 * inlined here: the legacy contract fields are gone, so the map owns them —
 * exactly the application-owned vocabulary README §3.4 describes.
 */
export const keystoneStatusColors: Partial<Record<KeystoneStatus, StatusPair>> = {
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
