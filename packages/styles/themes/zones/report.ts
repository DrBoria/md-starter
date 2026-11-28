import type { StatusPair, ThemeInterface } from "@md/styles/types";
import baseTheme from "../baseTheme.js";

/**
 * A ZONE theme for the REPORT situation (README §2): a dense, dark, code-first
 * reading surface — a page of panels, each panel a lifted surface with tinted
 * badges, hairlines and monospace paths. A consumer nests a `ThemeProvider`
 * around the report zone; the subtree resolves against this theme.
 *
 * The palette of the report was a private module before DISSOLVE-1; it is
 * expressed here through EXISTING contract fields — no new field, no new
 * variable (README §7.1):
 *
 * | report surface | contract field          | value                                        |
 * |----------------|-------------------------|----------------------------------------------|
 * | page           | `colors.section`        | `#0b0e14` (what the body is painted with)    |
 * | text           | `colors.sectionContent` | `#e2e8f2`                                     |
 * | raised surface | `colors.overlay`        | `#171f2e` (tiles, inputs, rows ON a panel)    |
 * | hairline       | `colors.status.edge`    | `#243044` (a border is always a status)       |
 * | focus ring     | `colors.highlighted`    | `#3a4a64`                                     |
 *
 * ## Two levels of surface, one name (README §3.2/§3.3)
 *
 * The report stacks surfaces: the page (`#0b0e14`), a panel on it (`#121722`),
 * and raised tiles inside the panel (`#171f2e`). `colors.section` already means
 * "the background of the section/page/card you are inside" (§3.3), so the three
 * levels are the SAME field read at three nesting depths: `reportTheme` is the
 * page, `reportPanelTheme` is the panel a `Surface` nests around its own children,
 * and inside a panel the raised level is `colors.overlay`. No `page` key, no
 * fourth surface name — a zone theme is how one colour of the contract changes
 * per depth (§2, §7.2).
 *
 * ## Status map — this zone's OWN vocabulary (README §3.4)
 *
 * The report paints by MEANING, never by a raw colour: a caller names a status
 * and the zone decides the pixels. Two groups:
 *
 *   • chrome (`edge`, `dim`, `faint`) — the zone's greys. Chrome is one ink, so
 *     `background === content`; `edge.paint` is the translucent edge the pill
 *     rim behind a badge with no status of its own is drawn in.
 *   • hues — one key per meaning the reports paint (accent for links/active,
 *     danger/warn/ok for severity, the comparison pair `same`/`differs` for the
 *     legend). A hue key carries the SAME ink at three strengths: `background`
 *     = 12% tint (the pill behind a badge), `content` = the ink itself (the word,
 *     the icon, the swatch), `paint` = 33% tint (the pill's rim, a range mark).
 *     The alphas are hand-tuned, not derivable (`color-mix` misses the captured
 *     values), so they are CARRIED EXACTLY — the board zone's lesson (§3.4).
 *
 * `same`/`differs` are SOLID: the legend chip and the lane swatch are the hue
 * itself, not a wash over a surface.
 *
 * ## Design tokens — this zone's own values (zone theme DATA)
 *
 * Legal zone DATA (like `codeEditor`'s `font.family`), not new fields: the report
 * is a CODE-CENTRIC zone, so its `text` font role is the monospace stack and its
 * titles keep the sans one; weights 400/650, the 12 / 12.5 / 15px scale, the
 * 16/16/12/8px rhythm, the 6px radius and `shadows.section: none` (a panel is a
 * flat lifted surface, not a floating card) all come from the report's own
 * measurements. Sizes with no slot stay `calc()` over a slot in the component
 * (README §4), never a new token.
 *
 * Interaction fragments are ready CSS the component only attaches (§4.3): the
 * report's hover lifts a row onto the raised layer without an underline, and its
 * focus ring is the `highlighted` hairline.
 */
const MONO = "'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace";
const SANS = "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";

/** One hue at the three strengths a report surface reads (JSDoc above). */
const hue = (ink: string): StatusPair => ({
	background: `${ink}1f`,
	content: ink,
	paint: `${ink}55`,
});

export const reportTheme = {
	...baseTheme,
	theme: "report",
	colors: {
		...baseTheme.colors,
		// The page itself (JSDoc table above).
		section: "#0b0e14",
		sectionContent: "#e2e8f2",
		// Tiles, inputs and rows that sit ON a panel.
		overlay: "#171f2e",
		highlighted: "#3a4a64",
		highlightedContent: "#e2e8f2",

		// This zone's own status vocabulary (README §3.4).
		status: {
			// Chrome keys — the zone's own greys; `edge.paint` rims a neutral pill.
			edge: { background: "#243044", content: "#243044", paint: "#24304488" },
			dim: { background: "#a9b5c5", content: "#a9b5c5" },
			faint: { background: "#7c8899", content: "#7c8899" },

			// Hues — one key per meaning; `accent` is the link/active ink.
			accent: hue("#6ea8fe"),
			amber: hue("#f0a35e"),
			violet: hue("#b48ef0"),
			teal: hue("#56c8a8"),
			rose: hue("#e879a0"),
			indigo: hue("#9aa7ff"),
			gold: hue("#ffd166"),
			grey: hue("#6b7788"),
			coral: hue("#f78c6c"),
			danger: hue("#ff6b6b"),
			warn: hue("#fbbf24"),
			ok: hue("#4ade80"),

			// The neutral slot: an ink for counts and marks that carry no judgement
			// of their own (what a product calls "skip", "ignored" or "excluded"
			// is its own word for this key).
			mute: hue("#a9b5c5"),

			// The comparison pair — solid, because a legend chip is the hue itself.
			same: { background: "#ff6b6b", content: "#ff6b6b" },
			differs: { background: "#5a6678", content: "#5a6678" },
		},
	},
	// Zone border tokens: the report's 6px control radius and 1px hairlines.
	border: { radius: "6px", size: "1px" },
	shadows: {
		...baseTheme.shadows,
		// A panel is a flat lifted surface: no drop shadow (README §5.2).
		section: "none",
	},
	font: {
		...baseTheme.font,
		family: {
			// The report reads as code: the `text` role is monospace, titles sans.
			text: MONO,
			title: SANS,
		},
		weight: {
			...baseTheme.font.weight,
			text: "400",
			title: "650",
		},
		// The report's own typographic scale (zone theme DATA — JSDoc above).
		sizes: { small: "12px", regular: "12.5px", large: "15px" },
		// The report's tracking: dense monospace UI is set a hair loose, and a
		// component that needs more multiplies this (`Caption` ×3) — the value is
		// zone DATA, never a number typed into a style block (README §4.2).
		spacing: "0.2px",
	},
	// Zone offsets: one rhythm for the whole report (page/section/gap/inner).
	offsets: {
		...baseTheme.offsets,
		page: "16px",
		section: "16px",
		betweenElements: "12px",
		elementContent: "8px",
	},
	effects: {
		...baseTheme.effects,
		interaction: {
			...baseTheme.effects.interaction,
			// A hovered row lifts onto the raised layer and keeps its underline off.
			hover: "background: #171f2e; text-decoration: none;",
			focus: "border-color: #3a4a64;",
		},
	},
	elements: {
		...baseTheme.elements,
		// The folder tree's column floor (the report's own measured width).
		sidebar: { width: "260px" },
	},
} satisfies ThemeInterface;

/**
 * The PANEL level of the report (JSDoc above): the same zone, one surface up.
 * A `Surface` nests this around its own children, so everything inside — the
 * panel's own background, its heads, its rows — resolves against `#121722`,
 * while the page around it stays on `reportTheme`. Everything else is inherited
 * (one zone, one vocabulary — README §2).
 */
export const reportPanelTheme = {
	...reportTheme,
	theme: "reportPanel",
	colors: {
		...reportTheme.colors,
		section: "#121722",
	},
} satisfies ThemeInterface;

export default reportTheme;
