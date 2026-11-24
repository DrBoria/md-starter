import { baseTheme } from "@md/styles/themes";
import type { ThemeInterface } from "@md/styles/themes/types";
import { theme } from "./theme";

// ── THE PAGE-LEVEL `@md` CONTRACT THEME ────────────────────────────────────
//
// The sections the report now composes (`@md-code/sections/folder-structure`) read
// ONLY the `@md` contract, and the nearest `ThemeProvider` is their source.
// This page is its own ZONE (a report page: sans UI, not a code surface), so
// it installs a complete theme built from THIS report's palette — no new
// contract field, no theme-name gate (README §2/§7).
//
// | contract field              | report palette              | value            |
// |-----------------------------|-----------------------------|------------------|
// | `colors.section`            | `color.panel`               | `#121722`        |
// | `colors.overlay`            | `color.panelAlt`            | `#171f2e`        |
// | `colors.sectionContent`     | `color.text`                | `#e2e8f2`        |
// | `colors.highlighted`        | `color.borderStrong`        | `#3a4a64` (the selected row / frame accent) |
// | `border.radius`             | `radius.sm`                 | `6px`          |
// | `offsets.SECTION`           | `space(4)` / `space(3)` / `space(2)` | `16px` / `12px` / `8px` |
// | `elements.sidebar.width`    | (new)                       | `260px` — the tree column floor |
//
// The chrome inks the contract has no entity for become this zone's CHROME KEYS
// of its open `colors.status` map (README §3.4 — the code board's `edge`/`dim`/
// `faint` idiom), and the report's count vocabulary (`duplicate`, `similar`,
// `part`, `trash`) is declared here ONCE, tinted exactly like the old `Badge`
// (`${hue}1f` surface, the hue as ink).
// WHY THIS IS DUPLICATED IN uu/eu/cu RATHER THAN ONE `@md/styles` FACTORY (D3):
// `@md/styles` ships ZERO status names (README §3.4 "Never in styles") and no
// application palette vocabulary. This file declares the report's COUNT
// vocabulary (`duplicate/similar/part/trash`) in its open `colors.status` map and
// maps a report-specific palette object (`theme.color.*`, `theme.radius.*`,
// `theme.space()`). Both are the report APPLICATION's data, not the design
// system's contract — extracting a factory into `@md/styles` would make the
// design system own this app's vocabulary, exactly what §3.4 forbids. The three
// copies therefore stay byte-identical on purpose; re-extract only into a shared
// REPORT package, never into `@md/styles`.
export const reportTheme: ThemeInterface = {
	...baseTheme,
	theme: "report",
	colors: {
		...baseTheme.colors,
		section: theme.color.panel,
		sectionContent: theme.color.text,
		overlay: theme.color.panelAlt,
		highlighted: theme.color.borderStrong,
		highlightedContent: theme.color.text,
		status: {
			// chrome keys — the zone's own greys (background === content)
			edge: { background: theme.color.border, content: theme.color.border },
			dim: { background: theme.color.textDim, content: theme.color.textDim },
			faint: { background: theme.color.textFaint, content: theme.color.textFaint },
			// the report's count vocabulary — one entry per kind the tree shows
			duplicate: { background: `${theme.color.danger}1f`, content: theme.color.danger },
			similar: { background: `${theme.color.warn}1f`, content: theme.color.warn },
			part: { background: `${theme.color.part}1f`, content: theme.color.part },
			trash: { background: `${theme.color.textDim}1f`, content: theme.color.textDim },
			// semantic inks the shared generic vocabulary reads by key: the link/
			// active accent, a warn line and the ok/fix mark
			accent: { background: theme.color.accent, content: theme.color.accent },
			warn: { background: theme.color.warn, content: theme.color.warn },
			ok: { background: theme.color.ok, content: theme.color.ok },
		},
	},
	border: { radius: theme.radius.sm, size: "1px" },
	shadows: { ...baseTheme.shadows, section: "none" },
	font: {
		...baseTheme.font,
		// the report is a CODE-CENTRIC zone: its `text` role is monospace so the
		// shared vocabulary's `font.family.text` (Mono, Chip, Value) keeps its
		// mono pixels; titles stay on the sans stack.
		family: { text: theme.font.mono, title: theme.font.sans },
		weight: { ...baseTheme.font.weight, text: "400", title: "650" },
		sizes: { small: "12px", regular: "12.5px", large: "15px" },
	},
	offsets: {
		page: theme.space(4),
		section: theme.space(4),
		betweenElements: theme.space(3),
		elementContent: theme.space(2),
	},
	effects: {
		...baseTheme.effects,
		interaction: {
			...baseTheme.effects.interaction,
			// the report's link/row hover: lift onto the panelAlt layer, no underline
			hover: `background: ${theme.color.panelAlt}; text-decoration: none;`,
			focus: `border-color: ${theme.color.borderStrong};`,
		},
	},
	elements: {
		...baseTheme.elements,
		// the folder tree's column floor (the old FoldersScreen.styles value)
		sidebar: { width: "260px" },
	},
};
