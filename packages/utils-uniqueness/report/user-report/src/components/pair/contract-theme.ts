"use strict";

import { codeBoard } from "@md/styles/themes";
import type { StatusPair, ThemeInterface } from "@md/styles/themes/types";
import { pairTheme } from "./theme";

// ── THE CONTRACT THEME the board will read (phase B3a) ─────────────────────
//
// The code-diff board is migrating from its INTERNAL feature theme
// (`paper/panel/edge/text/dim/faint/mono/paint/ribbon/shadow` + `colors`) to the
// `@md` contract (`ThemeInterface`). Until that lands the board still reads its
// internal theme — the element kept passing an internal `theme={…}` prop
// UNCHANGED — and the board installs that internal theme through its own
// nested `ThemeProvider` (see code-diff `board/provider.tsx`). The contract
// theme built here is installed by an OUTER `ThemeProvider` in `PairDiff.tsx`;
// that outer provider is inert TODAY (the board's inner provider overrides it
// for the whole board subtree) and becomes the single source the board reads
// once B3b removes the internal prop.
//
// The theme inherits `codeBoard` (the committed board preset expressed through
// contract fields) but overrides the palette with THIS report's own pair
// palette, so the contract values equal what the internal theme paints today.
//
// ## Palette override — verbatim from the internal theme supply
//
// | contract field            | this consumer's source                | value                                  |
// |---------------------------|---------------------------------------|----------------------------------------|
// | `colors.section`          | internal `paper` = `panelAlt`         | `#171f2e`                              |
// | `colors.overlay`          | internal `panel`                      | `#121722`                              |
// | `colors.sectionContent`   | internal `text`                       | `#e2e8f2`                              |
// | `colors.highlighted`      | internal `paint` = `mark.same`        | `rgba(255, 107, 107, 0.42)`            |
// | `colors.highlightedContent` | internal `text`                     | `#e2e8f2`                              |
// | `shadows.content`         | board preset (theme omits `shadow`)   | `0 1px 2px rgba(0,0,0,0.95), 0 0 2px rgba(0,0,0,0.85)` |
// | `font.family.{text,title}`| internal `mono`                       | `'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace` |
//
// ## Chrome keys — now CARRIED (B3b-1), no longer derived
//
// The board's four chrome greys are declared in this zone's `colors.status` map
// as chrome keys (background === content, chrome is one ink). B3b READS them
// directly instead of deriving them:
//
//   edge   = `#243044`
//   dim    = `#a9b5c5`
//   faint  = `#7c8899`
//   ribbon = `#e2e8f2` (the internal `ribbon` is the chrome `text`, a white
//            line through the corridor, NOT a `highlighted` mix)
//
// ## The tone record
//
// `StatusPair` now has FOUR channels (README §3.4): two required — `background`
// ← `fill`, `content` ← `line` (the caption ink; the legacy tone adapter maps `line`
// → `text`) — plus optional `hot`/`paint`. Here hot == content (`pairTheme.wash`
// hot == the ribbon line), so `hot` is CARRIED explicitly (= `tone.hot`, which
// equals `line`); there is no `paint` channel (falls back to `highlighted` =
// `pairTheme.mark.same`, which equals this board's `paint`). The EXACT record:
//
//   same:    { fill: rgba(255,107,107,0.16), line: rgba(255,107,107,0.30), lineHot: rgba(255,107,107,0.44), hot: rgba(255,107,107,0.30) }
//   differs: { fill: rgba(120,200,170,0.12), line: rgba(120,200,170,0.24), lineHot: rgba(120,200,170,0.36), hot: rgba(120,200,170,0.24) }
//   added:   { fill: rgba(120,200,170,0.12), line: rgba(120,200,170,0.24), hot: rgba(120,200,170,0.24) }
//   removed: { fill: rgba(255,107,107,0.16), line: rgba(255,107,107,0.30), hot: rgba(255,107,107,0.30) }

/** The board preset shadow — what the preset merge fills in because the internal
 *  theme supply omits `shadow`. */
const BOARD_SHADOW = "0 1px 2px rgba(0,0,0,0.95), 0 0 2px rgba(0,0,0,0.85)";

// One LIGHT colour per tone: the wash behind a row and the ribbon through the
// corridor are the SAME pale fill, so a lane is one continuous, non-shouting
// shape and never changes colour in the middle.
export const tones = {
	same: { fill: pairTheme.wash.same, line: pairTheme.ribbon.same, lineHot: pairTheme.ribbon.hot, hot: pairTheme.wash.hot },
	differs: { fill: pairTheme.wash.diff, line: pairTheme.ribbon.diff, lineHot: pairTheme.ribbon.hotDiff, hot: pairTheme.wash.hotDiff },
	// A one-sided member is its OWN lane (stub ribbon + word mark), never a row wash.
	added: { fill: pairTheme.wash.diff, line: pairTheme.ribbon.diff, hot: pairTheme.wash.hotDiff },
	removed: { fill: pairTheme.wash.same, line: pairTheme.ribbon.same, hot: pairTheme.wash.hot },
};

type PairTone = (typeof tones)[keyof typeof tones];

/** One legacy tone → one contract status pair: surface verbatim, caption ink
 *  from the `line` channel (falling back to the surface when absent), and the
 *  focused wash CARRIED from `hot` (== `line`). No `paint`: falls back to
 *  `highlighted` (= `mark.same`), which equals this board's paint. */
const statusPairOf = (tone: PairTone): StatusPair => ({
	background: tone.fill,
	content: tone.line ?? tone.fill,
	hot: tone.hot,
});

/** Build the COMPLETE contract theme this report installs around its board. */
export const buildContractTheme = (): ThemeInterface => ({
	...codeBoard,
	theme: "codeBoard",
	colors: {
		...codeBoard.colors,
		// internal `paper`
		section: pairTheme.chrome.panelAlt,
		// internal `panel`
		overlay: pairTheme.chrome.panel,
		// internal `text`
		sectionContent: pairTheme.chrome.text,
		// internal `paint`
		highlighted: pairTheme.mark.same,
		// light ink stays readable on the dark saturated wash
		highlightedContent: pairTheme.chrome.text,
		// this zone's own status vocabulary (README §3.4): tones + chrome keys
		status: {
			same: statusPairOf(tones.same),
			differs: statusPairOf(tones.differs),
			added: statusPairOf(tones.added),
			removed: statusPairOf(tones.removed),
			// chrome keys — the zone's own greys (background === content)
			edge: { background: "#243044", content: "#243044" },
			dim: { background: "#a9b5c5", content: "#a9b5c5" },
			faint: { background: "#7c8899", content: "#7c8899" },
			ribbon: { background: "#e2e8f2", content: "#e2e8f2" },
		},
	},
	shadows: {
		...codeBoard.shadows,
		content: BOARD_SHADOW,
	},
	font: {
		...codeBoard.font,
		// the board IS text: both roles read as its monospace stack
		family: { text: pairTheme.font.mono, title: pairTheme.font.mono },
		weight: { ...codeBoard.font.weight, text: "400" },
		transform: { ...codeBoard.font.transform, text: "none" },
	},
});
