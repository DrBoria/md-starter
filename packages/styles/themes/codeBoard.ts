import type { ThemeInterface } from './types.js';
import baseTheme from './baseTheme.js';

/**
 * A ZONE theme for the code-diff BOARD situation (README §2): the surface a
 * diff board sits on — its paper, the recessed rows/toolbar layer above it,
 * the wash behind painted text ranges and the six semantic row keys. A
 * component nests a `ThemeProvider` around the board zone and the whole
 * subtree resolves its contract fields against this theme.
 *
 * The palette is the board's dark-editor preset
 * (`packages/sections/default/data-display/CodeDiff/styles/default.ts`)
 * expressed through EXISTING contract fields — no new field, no new variable
 * (README §7.1). Mapping, verbatim from the preset:
 *
 * | board preset | contract field          | value                                          |
 * |--------------|-------------------------|------------------------------------------------|
 * | `paper`      | `colors.section`        | `#1e1f22` (the surface the board sits on)      |
 * | `text`       | `colors.sectionContent` | `#dfe1e5`                                       |
 * | `panel`      | `colors.overlay`        | `#2b2d30` (rows/toolbar sit ON paper → the layer above it) |
 * | `paint`      | `colors.highlighted`    | `rgba(120,160,255,0.4)` (wash behind painted ranges) |
 * | `shadow`     | `shadows.content`       | `0 1px 2px rgba(0,0,0,0.95), 0 0 2px rgba(0,0,0,0.85)` |
 * | `mono`       | `font.family.{text,title}` | `'JetBrains Mono', 'Fira Code', ui-monospace, monospace` |
 *
 * CONTRAST RULE of the preset: every wash is a DARK saturated tint so the
 * light glyph ink stays readable on it — hence `highlightedContent` is the
 * same light text as `sectionContent`, never a dark ink.
 *
 * The board IS text, so both font roles resolve to its monospace stack: the
 * contract has no `code` family — a code surface is exactly what a zone theme
 * is for (README §5.5, §6). The stack is the board's real one (not bare
 * `monospace`) to keep pixel parity. Everything else is inherited from the
 * abstract `baseTheme`.
 *
 * ## Status map — this zone's OWN vocabulary (README §3.4)
 *
 * `StatusPair` carries FOUR channels (README §3.4): two required — `background`
 * ← preset `fill` (standing row wash + ribbon band), `content` ← preset `text`
 * (caption ink) — and two OPTIONAL zone channels carried VERBATIM: `hot`
 * (focused wash of the ONE chain under the pointer) ← preset `hot`, `paint`
 * (wash behind a standing text mark) ← preset `paint`. Earlier revisions
 * derived these with `color-mix`; the per-key alphas are hand-tuned per palette
 * and NOT derivable (best-fit misses by up to ±0.165 alpha; oklab / nested-mix
 * / relative-colour routes are non-exact or rejected by css-tree), so under
 * the hard pixel-identical mandate they are CARRIED EXACTLY — no deltas.
 *
 * ## Board chrome (edge / dim / faint / ribbon) — the zone's own status keys
 *
 * `edge` `#393b40`, `dim` `#a8adbd`, `faint` `#6f737a`, `ribbon` `#8a8f98` are
 * not derivable either, so they become CHROME STATUS KEYS in this zone's map
 * (§3.4 "zone themes carry their own subset" — the zone's own vocabulary, not
 * application meanings). Chrome is one ink, so `background === content`. NO new
 * contract field: `status` is an existing open map.
 *
 * ## Design tokens & zIndex — this zone's own values (zone theme DATA)
 *
 * These are legal zone DATA (like `codeEditor`'s `font.family` override), NOT
 * new fields — a zone theme may override any existing token. Evidence:
 * `font.sizes` regular 12px / small 10.5px / large 11px (`Line`; `Fold`,
 * `Explanation`; `Bar`, `Typography`); `font.weight.title` 600 (`Text $header`,
 * `CounterBadge`); `offsets.elementContent` 8px (row/plate/text padding),
 * `betweenElements` 2px (`Above`/`InsideEnd` gap); `border.radius` 3px
 * (`CounterBadge`/`SelectBox`/`IconButton`), `border.size` 1px (board borders
 * are `1px solid`; base ships `var(--border-size)`). Other sizes (badge 9.5px,
 * select 9px, icon 10px) are NOT slots — B3b-2 derives them via
 * `calc(small ± 1px)` or transient props.
 *
 * `zIndex`: the board's four raw layers (`surface` Layer 1, `Plate` 2,
 * `CounterBadge`/`SelectBox`/`InsideEnd` 3, `Above` 4) become named keys on
 * top of the base set (zIndex is an OPEN `Record<string, number>`).
 *
 * ## Disabled interaction — the board's own fragment (README §4.3)
 *
 * `effects.interaction.disabled` is a ready CSS fragment the component only
 * attaches (`&:disabled { ... }`), never invents (README §4.3). Base ships
 * `opacity: 0.5; cursor: not-allowed`; the board's captured controls fade to
 * a `0.4` opacity and keep the default cursor, so this zone OVERRIDES only the
 * `disabled` fragment and inherits `hover`/`active`/`focus` unchanged.
 *
 * The board's disabled state is thus UNIFIED to this one fragment. The captured
 * `IconButton` toolbar (stage/undo, all four fixtures) is exactly opacity 0.4
 * cursor default, so parity is exact. `TextButton`'s former local `0.3`
 * disabled opacity is never captured at rest (the above-placement stage row is
 * reveal-hidden, not disabled), so it now reads the same 0.4 fragment with no
 * parity effect — one disabled look for the whole board, decided by the theme.
 */
const codeBoard = {
  ...baseTheme,
  theme: 'codeBoard',
  colors: {
    ...baseTheme.colors,
    // Board `paper` — the surface the board sits on.
    section: '#1e1f22',
    // Board `text` — the light glyph ink of the preset.
    sectionContent: '#dfe1e5',
    // Board `panel` — rows/toolbar sit ON paper, so they take the layer above.
    overlay: '#2b2d30',
    // Board `paint` — the default wash behind painted text ranges.
    highlighted: 'rgba(120,160,255,0.4)',
    // Light ink stays readable on any dark saturated wash (CONTRAST RULE).
    highlightedContent: '#dfe1e5',

    // This zone's own status vocabulary (README §3.4). Four channels per key,
    // ALL verbatim from the preset: `fill` → background, `text` → content,
    // `hot` → hot, `paint` → paint (hand-tuned, not derivable — see JSDoc).
    status: {
      duplicate: {
        background: 'rgba(255,107,107,0.16)',
        content: 'rgba(255,107,107,0.85)',
        hot: 'rgba(255,107,107,0.34)',
        paint: 'rgba(255,107,107,0.42)',
      },
      unique: {
        background: 'rgba(120,200,170,0.14)',
        content: 'rgba(120,200,170,0.85)',
        hot: 'rgba(120,200,170,0.32)',
        paint: 'rgba(120,200,170,0.36)',
      },
      added: {
        background: 'rgba(120,200,170,0.18)',
        content: 'rgba(120,200,170,0.9)',
        hot: 'rgba(120,200,170,0.38)',
        paint: 'rgba(120,200,170,0.38)',
      },
      removed: {
        background: 'rgba(255,107,107,0.18)',
        content: 'rgba(255,107,107,0.9)',
        hot: 'rgba(255,107,107,0.38)',
        paint: 'rgba(255,107,107,0.42)',
      },
      changed: {
        background: 'rgba(255,193,94,0.16)',
        content: 'rgba(255,193,94,0.9)',
        hot: 'rgba(255,193,94,0.34)',
        paint: 'rgba(255,193,94,0.4)',
      },
      conflict: {
        background: 'rgba(120,160,255,0.18)',
        content: 'rgba(120,160,255,0.9)',
        hot: 'rgba(120,160,255,0.38)',
        paint: 'rgba(120,160,255,0.4)',
      },

      // Chrome keys — the zone's own GREYS (README §3.4 zone-chrome idiom).
      // Chrome is a single ink, so background === content for each.
      edge: { background: '#393b40', content: '#393b40' },
      dim: { background: '#a8adbd', content: '#a8adbd' },
      faint: { background: '#6f737a', content: '#6f737a' },
      ribbon: { background: '#8a8f98', content: '#8a8f98' },
    },
  },
  // The board's local stacking layers, on top of the base set (JSDoc above).
  zIndex: {
    ...baseTheme.zIndex,
    boardSurface: 1,
    boardPlate: 2,
    boardBadge: 3,
    boardAbove: 4,
  },
  // Zone border tokens: the board's 1px hairlines and 3px control radius.
  border: {
    ...baseTheme.border,
    radius: '3px',
    size: '1px',
  },
  // Zone offsets: the board's 8px inner padding and 2px gaps.
  offsets: {
    ...baseTheme.offsets,
    betweenElements: '2px',
    elementContent: '8px',
  },
  shadows: {
    ...baseTheme.shadows,
    // Board `shadow` — the text-shadow underlay so glyphs read on a wash
    // (README §5.2: `content` is the only shadow placed on entityContent).
    content: '0 1px 2px rgba(0,0,0,0.95), 0 0 2px rgba(0,0,0,0.85)',
  },
  effects: {
    ...baseTheme.effects,
    // The board's captured disabled state (JSDoc above); hover/active/focus
    // stay inherited from the base theme (README §4.3).
    interaction: {
      ...baseTheme.effects.interaction,
      disabled: 'opacity: 0.4; cursor: default',
    },
  },
  font: {
    ...baseTheme.font,
    family: {
      // The board IS text: both roles read as its monospace stack.
      text: "'JetBrains Mono', 'Fira Code', ui-monospace, monospace",
      title: "'JetBrains Mono', 'Fira Code', ui-monospace, monospace",
    },
    weight: {
      ...baseTheme.font.weight,
      // Code stays regular weight regardless of the outer theme's headings.
      text: '400',
      // Group headers / counter badges are 600 in the board (JSDoc above).
      title: '600',
    },
    transform: {
      ...baseTheme.font.transform,
      // Code is never re-cased: the source must read exactly as written.
      text: 'none',
    },
    // The board's own typographic scale (zone theme DATA — JSDoc above).
    sizes: {
      small: '10.5px',
      regular: '12px',
      large: '11px',
    },
  },
} satisfies ThemeInterface;

export default codeBoard;
