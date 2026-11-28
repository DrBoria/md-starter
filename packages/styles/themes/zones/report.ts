import type { ThemeInterface } from "@md/styles/types";
import { defineTheme } from "../contract/defineTheme.js";
import { reportColors, reportSurface } from "../tokens/report.js";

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
export const reportTheme = /* @__PURE__ */ defineTheme(() => ({
	theme: "report",
	...reportSurface,
} satisfies ThemeInterface));

/**
 * The PANEL level of the report (JSDoc above): the same zone, one surface up.
 * A `Surface` nests this around its own children, so everything inside — the
 * panel's own background, its heads, its rows — resolves against `#121722`,
 * while the page around it stays on `reportTheme`. Everything else is inherited
 * (one zone, one vocabulary — README §2).
 */
export const reportPanelTheme = /* @__PURE__ */ defineTheme(() => ({
	...reportSurface,
	theme: "reportPanel",
	colors: {
		...reportColors,
		section: "#121722",
	},
} satisfies ThemeInterface));

export default reportTheme;
