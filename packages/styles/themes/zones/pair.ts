import type { ThemeInterface } from "@md/styles/types";
import { defineTheme } from "../contract/defineTheme.js";
import {
	boardColors,
	boardFont,
	boardShadows,
	boardSurface,
} from "../tokens/board.js";

/**
 * A ZONE theme for the PAIR situation (README §2): the dark comparison surface a
 * board of two (or five) code columns is drawn on — the paper under the lanes,
 * the recessed panel above it, the wash behind a row, the ribbon through the
 * corridor, the editor inks the tokenizer paints with.
 *
 * The palette of the pair view was a private module plus a runtime builder before
 * DISSOLVE-1; it is ONE static theme here, expressed through EXISTING contract
 * fields (README §7.1). It inherits the board preset (`tokens/board.ts`) — it already
 * expressed through contract fields — and overrides only what the pair surface
 * changes:
 *
 * | pair surface      | contract field          | value                                       |
 * |-------------------|-------------------------|---------------------------------------------|
 * | paper             | `colors.section`        | `#171f2e` (the layer the board sits on)      |
 * | panel             | `colors.overlay`        | `#121722` (the recessed toolbar/rows layer)  |
 * | text              | `colors.sectionContent` | `#e2e8f2`                                    |
 * | mark wash         | `colors.highlighted`    | `rgba(255, 107, 107, 0.42)`                  |
 * | text underlay     | `shadows.content`       | `0 1px 2px rgba(0,0,0,0.95), 0 0 2px rgba(0,0,0,0.85)` |
 * | mono              | `font.family.{text,title}` | `'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace` |
 *
 * CONTRAST RULE of the pair surface: every wash is a DARK saturated tint so the
 * light editor ink stays readable on it — `highlightedContent` is that light ink,
 * never a dark one. The board IS text, so both font roles resolve to monospace
 * (README §5.5, §6); radius, offsets, zIndex and effects stay inherited from the
 * board preset (the pair surface re-uses the board's 3px controls and 8px rows).
 *
 * ## Status map — this zone's OWN vocabulary (README §3.4)
 *
 * Three groups, all read BY KEY by the board and the report around it:
 *
 *   • tones (`same`, `differs`, `added`, `removed`) — the comparison itself.
 *     `StatusPair` carries FOUR channels: `background` = the standing row wash,
 *     `content` = the ribbon and caption ink (the same hue held stronger),
 *     `hot` = the focused wash of the ONE lane under the pointer, `paint` = the
 *     wash behind a standing text mark. Every alpha is hand-tuned and NOT
 *     derivable (`color-mix` misses the captured values by up to ±0.165 alpha),
 *     so the four channels are CARRIED EXACTLY — the board zone's lesson.
 *   • chrome (`edge`, `dim`, `faint`, `ribbon`) — the zone's own greys: the
 *     hairline, the quiet caption ink, the quietest ink, and the white line
 *     through the corridor. Chrome is one ink, so `background === content`.
 *   • editor inks (`keyword`, `string`, `number`, `class-name`,
 *     `function-variable`, `operator`, `comment`) — one key per Prism token class
 *     the tokenizer emits (the key IS the class, §3.4 "the zone's vocabulary").
 *     A tokenizer reads `colors.status?.[kind]?.content` and falls back to the
 *     surface's own ink, so no component carries a hex and no component imports a
 *     theme file.
 *
 * `sameBand`/`differsBand` are the SOLID hues (not washes): the legend chip and
 * the lane-identity ink are the hue itself, and the opaque value is not derivable
 * from the translucent channels above.
 *
 * ## Zone DATA
 *
 * `font.weight.text` 400 and `font.transform.text` `none` are the board's own
 * typographic facts (a code surface never re-cases its source). `border`,
 * `offsets`, `zIndex` and `effects` are inherited from the board preset unchanged.
 */
export const pairTheme = /* @__PURE__ */ defineTheme(() => ({
	...boardSurface,
	theme: "pair",
	colors: {
		...boardColors,
		// The paper the board sits on (JSDoc table above).
		section: "#171f2e",
		// The recessed toolbar/rows layer above the paper.
		overlay: "#121722",
		sectionContent: "#e2e8f2",
		// The standing mark behind a painted text range.
		highlighted: "rgba(255, 107, 107, 0.42)",
		// Light ink stays readable on any dark saturated wash (CONTRAST RULE).
		highlightedContent: "#e2e8f2",

		status: {
			// The comparison tones — four channels, carried verbatim (JSDoc above).
			same: {
				background: "rgba(255, 107, 107, 0.16)",
				content: "rgba(255, 107, 107, 0.3)",
				hot: "rgba(255, 107, 107, 0.3)",
				paint: "rgba(255, 107, 107, 0.42)",
			},
			differs: {
				background: "rgba(120, 200, 170, 0.12)",
				content: "rgba(120, 200, 170, 0.24)",
				hot: "rgba(120, 200, 170, 0.24)",
				paint: "rgba(120, 200, 170, 0.34)",
			},
			// A one-sided member is its OWN lane: a stub ribbon + word mark, never a
			// row wash, so it carries its hue's own channels.
			added: {
				background: "rgba(120, 200, 170, 0.12)",
				content: "rgba(120, 200, 170, 0.24)",
				hot: "rgba(120, 200, 170, 0.24)",
				paint: "rgba(120, 200, 170, 0.34)",
			},
			removed: {
				background: "rgba(255, 107, 107, 0.16)",
				content: "rgba(255, 107, 107, 0.3)",
				hot: "rgba(255, 107, 107, 0.3)",
				paint: "rgba(255, 107, 107, 0.42)",
			},

			// The solid lane hues — a legend chip is the hue itself (JSDoc above).
			sameBand: { background: "rgb(255,107,107)", content: "rgb(255,107,107)" },
			differsBand: { background: "rgb(120,200,170)", content: "rgb(120,200,170)" },

			// Chrome keys — the zone's own greys (background === content).
			edge: { background: "#243044", content: "#243044" },
			dim: { background: "#a9b5c5", content: "#a9b5c5" },
			faint: { background: "#7c8899", content: "#7c8899" },
			ribbon: { background: "#e2e8f2", content: "#e2e8f2" },

			// Editor inks — one key per Prism class the tokenizer emits.
			comment: { background: "#8b98a9", content: "#8b98a9" },
			keyword: { background: "#c792ea", content: "#c792ea" },
			string: { background: "#c3e88d", content: "#c3e88d" },
			number: { background: "#f78c6c", content: "#f78c6c" },
			"class-name": { background: "#ffcb6b", content: "#ffcb6b" },
			"function-variable": { background: "#82aaff", content: "#82aaff" },
			operator: { background: "#89ddff", content: "#89ddff" },
		},
	},
	shadows: {
		...boardShadows,
		// The text-shadow underlay so glyphs read on a wash (README §5.2).
		content: "0 1px 2px rgba(0,0,0,0.95), 0 0 2px rgba(0,0,0,0.85)",
	},
	font: {
		...boardFont,
		// The pair surface IS text: both roles read as its monospace stack.
		family: {
			text: "'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace",
			title: "'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace",
		},
		weight: { ...boardFont.weight, text: "400" },
		transform: { ...boardFont.transform, text: "none" },
	},
} satisfies ThemeInterface));

export default pairTheme;
