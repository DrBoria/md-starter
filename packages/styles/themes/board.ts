import type { ThemeInterface } from "@md/styles/types";
import { defineTheme } from "./contract/defineTheme.js";
import { boardSurface } from "./tokens/board.js";

/**
 * A ZONE theme for the code-diff BOARD situation (README §2): the surface a board
 * sits on — its paper, the recessed rows/toolbar layer above it, the wash behind
 * painted text ranges, the six semantic row keys. A component nests a
 * `ThemeProvider` around the board zone; the subtree resolves against this theme.
 *
 * The palette is the board's dark-editor preset
 * (`packages/sections/default/data-display/CodeDiff/styles/default.ts`) expressed
 * through EXISTING contract fields — no new field, no new variable (README §7.1):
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
 * CONTRAST RULE of the preset: every wash is a DARK saturated tint so the light glyph
 * ink stays readable on it — `highlightedContent` is that light ink, never a dark one.
 *
 * The board IS text, so both font roles resolve to its monospace stack — there is no
 * `code` family (README §5.5, §6). The stack is the board's real one (not bare
 * `monospace`) for pixel parity; the rest is inherited from `baseTheme`.
 *
 * ## Status map — this zone's OWN vocabulary (README §3.4)
 *
 * `StatusPair` carries FOUR channels: two required — `background` ← preset `fill`
 * (standing row wash + ribbon band), `content` ← preset `text` (caption ink) — and two
 * OPTIONAL zone channels carried VERBATIM: `hot` (focused wash of the ONE chain under
 * the pointer) ← preset `hot`, `paint` (wash behind a standing text mark) ← preset
 * `paint`. Deriving them with `color-mix` was tried and rejected: the per-key alphas
 * are hand-tuned and NOT derivable (best fit misses by up to ±0.165 alpha; oklab /
 * nested-mix routes are non-exact or rejected by css-tree), so under the hard
 * pixel-identical mandate they are CARRIED EXACTLY.
 *
 * ## Board chrome (edge / dim / faint / ribbon) — the zone's own status keys
 *
 * `edge` `#393b40`, `dim` `#a8adbd`, `faint` `#6f737a`, `ribbon` `#8a8f98` are not
 * derivable either, so they become CHROME STATUS KEYS in this zone's map (§3.4 "zone
 * themes carry their own subset" — the zone's vocabulary, not application meanings).
 * Chrome is one ink, so `background === content`; `status` is an existing open map.
 * ## Design tokens & zIndex — this zone's own values (zone theme DATA)
 *
 * Legal zone DATA (like `codeEditor`'s `font.family`), NOT new fields: a zone theme
 * may override any existing token. Evidence: `font.sizes` regular 12px / small
 * 10.5px / large 11px (`Line`; `Fold`, `Explanation`; `Bar`, `Typography`);
 * `font.weight.title` 600 (`Text $header`, `CounterBadge`); `offsets.elementContent`
 * 8px (row/plate/text padding), `betweenElements` 2px (`Above`/`InsideEnd` gap);
 * `border.radius` 3px (`CounterBadge`/`SelectBox`/`IconButton`), `border.size` 1px
 * (board borders are `1px solid`). Other sizes (badge 9.5px, select 9px, icon 10px)
 * are NOT slots — B3b-2 derives them via `calc(small ± 1px)` or transient props.
 * `zIndex`: the board's four raw layers (`surface` 1, `Plate` 2,
 * `CounterBadge`/`SelectBox`/`InsideEnd` 3, `Above` 4) become named keys on top of
 * the base set (zIndex is an OPEN `Record<string, number>`).
 *
 * ## Disabled interaction — the board's own fragment (README §4.3)
 *
 * `effects.interaction.disabled` is a ready CSS fragment the component only
 * attaches (`&:disabled { ... }`), never invents. Base ships `opacity: 0.5; cursor:
 * not-allowed`; the board's captured controls fade to `0.4` and keep the default
 * cursor, so this zone overrides ONLY `disabled` (inheriting `hover`/`active`/
 * `focus`). The captured `IconButton` toolbar (stage/undo, all four fixtures) is
 * exactly opacity 0.4 cursor default, so parity is exact — one disabled look for the
 * whole board, decided by the theme.
 */
/**
 * The board theme: the zone's data ({@link boardSurface}) with its name. The
 * data lives in `tokens/board.ts` so the pair zone can inherit the board
 * preset without spreading this theme object (README §2).
 */
const codeBoard = /* @__PURE__ */ defineTheme(() => ({
	theme: "codeBoard",
	...boardSurface,
} satisfies ThemeInterface));

export default codeBoard;
