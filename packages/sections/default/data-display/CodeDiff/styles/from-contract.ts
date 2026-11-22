import { codeEditor } from '@md/styles';
import type { ThemeInterface } from '@md/styles/types';

import type { SemanticColor, Theme } from './theme-types.js';

/**
 * THEME BRIDGE — contract theme → board feature theme.
 *
 * The board is a self-contained feature library with its own theme model
 * (`Theme`): a surface palette (`paper`, `panel`, `edge`, `text`, `dim`,
 * `faint`, `mono`, `paint`, `ribbon`, `shadow`) plus an open map of semantic
 * colour keys. Those internal styled components read `p.theme.mono` etc. — the
 * board's own feature contract, not the `@md` contract. This module is the ONE
 * place where the section translates the `@md` contract into that feature
 * theme, so the section itself never reads anything but `@md` fields.
 *
 * Mapping (README §5.1 / §3.4):
 *
 * | board field | contract source                                   |
 * |-------------|---------------------------------------------------|
 * | `paper`     | `colors.section` (the surface the board sits on)  |
 * | `panel`     | `colors.overlay` (the recessed rows/toolbar wash) |
 * | `edge`      | `color-mix(sectionContent 25%, transparent)`      |
 * | `text`      | `colors.sectionContent`                           |
 * | `dim`       | `color-mix(sectionContent 60%, transparent)`      |
 * | `faint`     | `color-mix(sectionContent 35%, transparent)`      |
 * | `mono`      | `font.family.text` (monospace inside the code zone)|
 * | `paint`     | `color-mix(highlighted 40%, transparent)`         |
 * | `ribbon`    | `color-mix(highlighted 60%, transparent)`         |
 * | `shadow`    | `shadows.content`                                 |
 * | `colors.*`  | `colors.status.*` (owner vocabulary, see below)   |
 *
 * `panel` is `overlay`, not `section`: the board's rows and toolbar sit ON
 * `paper`, so they need the layer above the page (README §3.1's `overlay`
 * entity) to read as a separate plane. Using `section` for both would flatten
 * rows into the backdrop.
 *
 * SEMANTIC KEYS ARE APPLICATION VOCABULARY (README §3.4): the board invents no
 * hue. Every key the nearest theme's open `colors.status` map declares is
 * translated into a board `SemanticColor`; a key the map does not declare falls
 * back to the board's standalone preset (`default-theme.ts`) through
 * `resolveTheme`'s shallow merge. The status map owns the hues; the board only
 * paints with the keys it receives.
 */

/** `color-mix` a colour with transparency — the established muted-tone idiom. */
const mute = (color: string, percent: number): string =>
  `color-mix(in srgb, ${color} ${percent}%, transparent)`;

/** One owner status pair → one board semantic colour. */
const semanticFromStatus = (pair: {
  readonly background: string;
  readonly content: string;
}): SemanticColor => ({
  // The standing wash is the owner's status surface.
  fill: pair.background,
  // The hot chain is the same wash nudged toward the status ink.
  hot: `color-mix(in srgb, ${pair.content} 18%, ${pair.background})`,
  // Captions/explanations in this key are the owner's status ink.
  text: pair.content,
  // Text marks are the status ink as a translucent wash.
  paint: mute(pair.content, 30),
});

/**
 * Derive the board feature theme from the nearest `@md` contract theme.
 *
 * Returns a PARTIAL theme: omitted semantic keys fall back to the preset.
 */
export const boardThemeFromContract = (theme: ThemeInterface): Partial<Theme> => {
  const content = theme.colors.sectionContent;
  const status = theme.colors.status ?? {};

  const colors = Object.fromEntries(
    Object.entries(status).map(([key, pair]) => {
      if (pair === undefined) return [key, undefined];

      return [key, semanticFromStatus(pair)];
    }),
  ) as Record<string, SemanticColor>;

  return {
    paper: theme.colors.section,
    panel: theme.colors.overlay,
    edge: mute(content, 25),
    text: content,
    dim: mute(content, 60),
    faint: mute(content, 35),
    mono: theme.font.family.text,
    paint: mute(theme.colors.highlighted, 40),
    ribbon: mute(theme.colors.highlighted, 60),
    shadow: theme.shadows.content,
    ...(Object.keys(colors).length === 0 ? {} : { colors }),
  };
};

/**
 * A code ZONE over the nearest theme's palette: the whole font role set comes
 * from the `codeEditor` zone theme (README §5.5 — a code surface IS text, so
 * its `text` family is monospace), while colours stay the nearest theme's so
 * the board belongs to the page it sits on. No contract field is invented: the
 * zone is composed from values the contract already owns.
 */
export const codeZoneFromContract = (theme: ThemeInterface): ThemeInterface => ({
  ...theme,
  theme: codeEditor.theme,
  font: {
    ...theme.font,
    family: codeEditor.font.family,
    weight: codeEditor.font.weight,
    transform: codeEditor.font.transform,
  },
});
