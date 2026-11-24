import type { StatusPair, ThemeInterface } from '@md/styles/themes/types';

/**
 * Resolve the section's non-entity colours from the NEAREST `@md` theme.
 *
 * `styles.ts` reads ONLY contract fields; the few inks the contract has no
 * entity for (a hairline `edge`, secondary `dim`, tertiary `faint` text) are
 * zone CHROME: the nearest theme may declare them as fixed keys of its own open
 * `colors.status` map (README §3.4 — "zone themes carry their own subset", the
 * exact idiom of the code board's `edge`/`dim`/`faint`/`ribbon`). When the zone
 * declares none, each falls back to the zone pair, so an un-augmented theme
 * (base) still paints something readable.
 *
 * No new contract field, no per-theme branch: the values are theme DATA read
 * once, in JavaScript, and handed to the styles as transient props.
 */
export interface FolderChrome {
  /** The hairline a surface is framed with. */
  readonly edge: string;
  /** Secondary ink: a quiet label, a finding's line. */
  readonly dim: string;
  /** Tertiary ink: a hint, a placeholder. */
  readonly faint: string;
}

/** One status record, or `undefined` when the theme does not declare the key. */
const statusOf = (theme: ThemeInterface, key: string): StatusPair | undefined => theme.colors.status?.[key];

/** The chrome inks of the nearest theme (see `FolderChrome`). */
export const chromeOf = (theme: ThemeInterface): FolderChrome => ({
  edge: statusOf(theme, 'edge')?.content ?? theme.colors.sectionContent,
  dim: statusOf(theme, 'dim')?.content ?? theme.colors.sectionContent,
  faint: statusOf(theme, 'faint')?.content ?? theme.colors.sectionContent,
});

/** A badge's surface and ink, from a `colors.status` tone (fallback: the zone). */
export const toneOf = (theme: ThemeInterface, tone?: string): { background: string; content: string } => {
  const pair = tone ? statusOf(theme, tone) : undefined;
  return {
    background: pair?.background ?? theme.colors.overlay,
    content: pair?.content ?? theme.colors.sectionContent,
  };
};
