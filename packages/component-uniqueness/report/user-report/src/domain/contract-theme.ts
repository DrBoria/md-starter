"use strict";

import { codeBoard } from "@md/styles/themes";
import type { StatusPair, ThemeInterface } from "@md/styles/themes/types";
import { boardTheme, tonesWithPaint as tones } from "@md-code/report-shared/tones";

// ── THE CONTRACT THEME the board will read (phase B3a) ─────────────────────
//
// The code-diff board is migrating from its INTERNAL feature theme
// (`paper/panel/edge/text/dim/faint/mono/paint/ribbon/shadow` + `colors`) to the
// `@md` contract (`ThemeInterface`). Until that lands the board still reads its
// internal theme — `PairBoard` kept passing an internal `theme={…}` prop
// UNCHANGED — and installs that internal theme through its own nested
// `ThemeProvider` (code-diff `board/provider.tsx`). The contract theme built
// here is installed by an OUTER `ThemeProvider`; that provider is inert TODAY
// (the board's inner provider overrides it for the whole board subtree) and
// becomes the single source the board reads once B3b removes the internal prop.
//
// The theme inherits `codeBoard` (the committed board preset) but overrides the
// palette with THIS report's own pair palette, so contract values equal what
// the internal theme paints today.
//
// ## Palette override — verbatim from the internal `boardTheme`
//
// | contract field              | internal `boardTheme` | value                                                  |
// |-----------------------------|-----------------------|--------------------------------------------------------|
// | `colors.section`            | `paper`               | `#171f2e` (report `panelAlt`)                          |
// | `colors.overlay`            | `panel`               | `#121722`                                              |
// | `colors.sectionContent`     | `text`                | `#e2e8f2`                                              |
// | `colors.highlighted`        | `paint` = `mark.same` | `rgba(255, 107, 107, 0.42)`                            |
// | `colors.highlightedContent` | `text`                | `#e2e8f2`                                              |
// | `shadows.content`           | board preset (omitted)| `0 1px 2px rgba(0,0,0,0.95), 0 0 2px rgba(0,0,0,0.85)` |
// | `font.family.{text,title}`  | `mono`                | `'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace` |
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
// → `text`) — plus optional `hot`/`paint`. This consumer also carries a `paint`
// mark wash, so BOTH are CARRIED: `hot` ← `tone.hot` (== `line`) and `paint` ←
// `tone.paint` (per-key: same/removed = mark.same, differs/added = mark.diff).
// The EXACT record:
//
//   same:    { fill: rgba(255,107,107,0.16), line: rgba(255,107,107,0.30), lineHot: rgba(255,107,107,0.44), hot: rgba(255,107,107,0.30), paint: rgba(255,107,107,0.42) }
//   differs: { fill: rgba(120,200,170,0.12), line: rgba(120,200,170,0.24), lineHot: rgba(120,200,170,0.36), hot: rgba(120,200,170,0.24), paint: rgba(120,200,170,0.34) }
//   added:   { fill: rgba(120,200,170,0.12), line: rgba(120,200,170,0.24), hot: rgba(120,200,170,0.24), paint: rgba(120,200,170,0.34) }
//   removed: { fill: rgba(255,107,107,0.16), line: rgba(255,107,107,0.30), hot: rgba(255,107,107,0.30), paint: rgba(255,107,107,0.42) }

/** The board preset shadow — what the preset merge fills in because `boardTheme`
 *  omits `shadow`. */
const BOARD_SHADOW = "0 1px 2px rgba(0,0,0,0.95), 0 0 2px rgba(0,0,0,0.85)";

type PairTone = (typeof tones)[keyof typeof tones];

/** One legacy tone → one contract status pair: surface verbatim, caption ink
 *  from the `line` channel (falling back to the surface when absent), the
 *  focused wash CARRIED from `hot` (== `line`), and the mark wash CARRIED from
 *  `paint` (cu has per-key paint: mark.same vs mark.diff). */
const statusPairOf = (tone: PairTone): StatusPair => ({
	background: tone.fill,
	content: tone.line ?? tone.fill,
	hot: tone.hot,
	paint: tone.paint,
});

/** Build the COMPLETE contract theme this report installs around its board. */
export const buildContractTheme = (): ThemeInterface => ({
	...codeBoard,
	theme: "codeBoard",
	colors: {
		...codeBoard.colors,
		// internal `paper`
		section: boardTheme.paper,
		// internal `panel`
		overlay: boardTheme.panel,
		// internal `text`
		sectionContent: boardTheme.text,
		// internal `paint`
		highlighted: boardTheme.paint,
		// light ink stays readable on the dark saturated wash
		highlightedContent: boardTheme.text,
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
		family: { text: boardTheme.mono, title: boardTheme.mono },
		weight: { ...codeBoard.font.weight, text: "400" },
		transform: { ...codeBoard.font.transform, text: "none" },
	},
});
