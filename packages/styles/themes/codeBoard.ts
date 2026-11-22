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
 * The board paints six semantic keys. `StatusPair` has TWO channels; the
 * board's preset has FOUR per key (`fill` / `hot` / `text` / `paint`). The
 * pair carries the two PRIMARY channels VERBATIM:
 *
 * - `background` ← preset `fill` (the standing row wash + ribbon band);
 * - `content`    ← preset `text` (caption / explanation ink).
 *
 * The other two are DERIVED by the bridge (README §7.3 — compute, don't
 * store) and must never be added to the contract. B3's migration uses the
 * established idioms of `CodeDiff/styles/from-contract.ts`:
 *
 * ```ts
 * hot   = color-mix(in srgb, pair.content 18%, pair.background)
 * paint = color-mix(in srgb, pair.content 30%, transparent)  // mute(content, 30)
 * ```
 *
 * Both status entries of a key share one hue, so an `in srgb` mix is a pure
 * alpha interpolation. Preset vs formula (alpha only; RGB identical):
 *
 * | key       | preset `hot` | formula | Δ      | preset `paint` | formula | Δ      |
 * |-----------|--------------|---------|--------|----------------|---------|--------|
 * | duplicate | 0.34         | 0.2842  | -0.056 | 0.42           | 0.255   | -0.165 |
 * | unique    | 0.32         | 0.2678  | -0.052 | 0.36           | 0.255   | -0.105 |
 * | added     | 0.38         | 0.3096  | -0.070 | 0.38           | 0.270   | -0.110 |
 * | removed   | 0.38         | 0.3096  | -0.070 | 0.42           | 0.270   | -0.150 |
 * | changed   | 0.34         | 0.2932  | -0.047 | 0.40           | 0.270   | -0.130 |
 * | conflict  | 0.38         | 0.3096  | -0.070 | 0.40           | 0.270   | -0.130 |
 *
 * The formulas reproduce the preset's HUE exactly but paint `hot` and
 * `paint` lighter (smaller alpha) than the preset by the deltas above. This
 * is recorded, not "fixed" here: B3 decides whether pixel parity needs the
 * preset's stronger alphas, and there is no contract field to widen.
 *
 * ## Board chrome (edge / dim / faint / ribbon) — derived, never stored
 *
 * The board also reads `edge` `#393b40`, `dim` `#a8adbd`, `faint` `#6f737a`,
 * `ribbon` `#8a8f98`. They have NO contract field; per README §7.3 B3 derives
 * them from `colors.sectionContent` over `colors.section`. `color-mix(in srgb,
 * X p%, Y)` is a PER-CHANNEL linear interpolation, and the preset greys carry
 * a slight blue shift, so no single `p` reproduces all three channels. The
 * best-fit `p` (least squares over R,G,B) and its rounded result:
 *
 * | chrome   | preset    | formula (B3 spec)                                        | derived   | Δ R,G,B |
 * |----------|-----------|-----------------------------------------------------------|-----------|---------|
 * | `edge`   | `#393b40` | `color-mix(in srgb, ${sectionContent} 14.6%, ${section})` | `#3a3b3e` | +1, 0, -2 |
 * | `faint`  | `#6f737a` | `color-mix(in srgb, ${sectionContent} 43.5%, ${section})` | `#727377` | +3, 0, -3 |
 * | `dim`    | `#a8adbd` | `color-mix(in srgb, ${sectionContent} 74.8%, ${section})` | `#aeb0b4` | +6, +3, -9 |
 * | `ribbon` | `#8a8f98` | `color-mix(in srgb, ${sectionContent} 58.1%, ${section})` | `#8e9093` | +4, +1, -5 |
 *
 * Exact per-channel solutions (to show why one `p` cannot fit): `edge`
 * 13.99 / 14.43 / 15.38 %, `faint` 41.97 / 43.30 / 45.13 %, `dim` 71.50 /
 * 73.20 / 79.49 %, `ribbon` 55.96 / 57.73 / 60.51 %. Mixing over
 * `colors.overlay` (`#2b2d30`) is an alternative base with best fits of
 * 8.1 / 39.2 / 72.8 / 54.9 % and the SAME residuals for `dim` and `ribbon`
 * (slightly better on `edge`, slightly worse on `faint`) — README §3.1 treats
 * chrome as belonging to the plane it is painted on, so B3 may pick either;
 * `section` is the simpler base (no dependency on `overlay` being opaque).
 *
 * The existing bridge's formulas are NOT pixel-parity and are superseded by
 * the table above: its `mute(content, 25 / 35 / 60)` for `edge / faint / dim`
 * lands at `#4e5053 / #626366 / #929397` — deltas of +21,+21,+19 /
 * -13,-16,-20 / -22,-26,-38 vs the preset. Its
 * `ribbon = mute(highlighted, 60)` yields a BLUE tint (`#333d57`) where the
 * preset ribbon is a neutral grey: delta ≈ -87,-81,-65, so ribbon is a
 * `sectionContent` grey (52–60 %), not a `highlighted` mix. Likewise the
 * preset `paint` is `colors.highlighted` VERBATIM (`rgba(120,160,255,0.4)`),
 * so B3 should read `highlighted` directly rather than
 * `mute(highlighted, 40)` (which halves the alpha to 0.16).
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

    // This zone's own status vocabulary (README §3.4). Two primary channels
    // per key, verbatim from the preset: `fill` → background, `text` → content.
    status: {
      duplicate: {
        background: 'rgba(255,107,107,0.16)',
        content: 'rgba(255,107,107,0.85)',
      },
      unique: {
        background: 'rgba(120,200,170,0.14)',
        content: 'rgba(120,200,170,0.85)',
      },
      added: {
        background: 'rgba(120,200,170,0.18)',
        content: 'rgba(120,200,170,0.9)',
      },
      removed: {
        background: 'rgba(255,107,107,0.18)',
        content: 'rgba(255,107,107,0.9)',
      },
      changed: {
        background: 'rgba(255,193,94,0.16)',
        content: 'rgba(255,193,94,0.9)',
      },
      conflict: {
        background: 'rgba(120,160,255,0.18)',
        content: 'rgba(120,160,255,0.9)',
      },
    },
  },
  shadows: {
    ...baseTheme.shadows,
    // Board `shadow` — the text-shadow underlay so glyphs read on a wash
    // (README §5.2: `content` is the only shadow placed on entityContent).
    content: '0 1px 2px rgba(0,0,0,0.95), 0 0 2px rgba(0,0,0,0.85)',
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
    },
    transform: {
      ...baseTheme.font.transform,
      // Code is never re-cased: the source must read exactly as written.
      text: 'none',
    },
  },
} satisfies ThemeInterface;

export default codeBoard;
