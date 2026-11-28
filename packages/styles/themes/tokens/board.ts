import type { ThemeInterface } from "@md/styles/types";
import animation from "./base/animation.js";
import effects from "./base/effects.js";
import offsets from "./base/offsets.js";
import shadows from "./base/shadows.js";
import geometry from "./base/shape.js";
import typography from "./base/typography.js";
import elements from "./elements.js";
import screens from "./screens.js";
import variables from "./variables.js";
import zIndexes from "./zIndexes.js";

/**
 * The board zone's DATA (README §2, §3.4): the dark code-board preset expressed
 * through contract fields, every value verbatim from the captured board. This
 * is a token table, not a theme: it has no `theme` key and no consumer may
 * treat it as one.
 *
 * Both the board theme (`themes/board.ts`) and the pair zone
 * (`themes/zones/pair.ts`, which inherits the board preset) compose these
 * tables. They never spread the board THEME object: a spread of one theme
 * inside another survives tree-shaking as a side effect and drags the whole
 * theme (its `theme: "codeBoard"` literal included) into any bundle that
 * merely mentions the pair zone.
 */

/** Board `paper`/`text`/`panel`/`paint` plus the zone's own status vocabulary. */
export const boardColors = {
	// Board `paper` — the surface the board sits on.
	section: "#1e1f22",
	// Board `text` — the light glyph ink of the preset.
	sectionContent: "#dfe1e5",
	// Board `panel` — rows/toolbar sit ON paper, so they take the layer above.
	overlay: "#2b2d30",
	// Board `paint` — the default wash behind painted text ranges.
	highlighted: "rgba(120,160,255,0.4)",
	// Light ink stays readable on any dark saturated wash (CONTRAST RULE).
	highlightedContent: "#dfe1e5",

	// This zone's own status vocabulary (README §3.4). Four channels per key,
	// ALL verbatim from the preset: `fill` → background, `text` → content,
	// `hot` → hot, `paint` → paint (hand-tuned, not derivable — see JSDoc).
	status: {
		duplicate: {
			background: "rgba(255,107,107,0.16)",
			content: "rgba(255,107,107,0.85)",
			hot: "rgba(255,107,107,0.34)",
			paint: "rgba(255,107,107,0.42)",
		},
		unique: {
			background: "rgba(120,200,170,0.14)",
			content: "rgba(120,200,170,0.85)",
			hot: "rgba(120,200,170,0.32)",
			paint: "rgba(120,200,170,0.36)",
		},
		added: {
			background: "rgba(120,200,170,0.18)",
			content: "rgba(120,200,170,0.9)",
			hot: "rgba(120,200,170,0.38)",
			paint: "rgba(120,200,170,0.38)",
		},
		removed: {
			background: "rgba(255,107,107,0.18)",
			content: "rgba(255,107,107,0.9)",
			hot: "rgba(255,107,107,0.38)",
			paint: "rgba(255,107,107,0.42)",
		},
		changed: {
			background: "rgba(255,193,94,0.16)",
			content: "rgba(255,193,94,0.9)",
			hot: "rgba(255,193,94,0.34)",
			paint: "rgba(255,193,94,0.4)",
		},
		conflict: {
			background: "rgba(120,160,255,0.18)",
			content: "rgba(120,160,255,0.9)",
			hot: "rgba(120,160,255,0.38)",
			paint: "rgba(120,160,255,0.4)",
		},

		// Chrome keys — the zone's own GREYS (README §3.4 zone-chrome idiom).
		// Chrome is a single ink, so background === content for each.
		edge: { background: "#393b40", content: "#393b40" },
		dim: { background: "#a8adbd", content: "#a8adbd" },
		faint: { background: "#6f737a", content: "#6f737a" },
		ribbon: { background: "#8a8f98", content: "#8a8f98" },
	},
} satisfies ThemeInterface["colors"];

/** Board `shadow` — the text-shadow underlay so glyphs read on a wash. */
export const boardShadows: ThemeInterface["shadows"] = {
	...shadows,
	content: "0 1px 2px rgba(0,0,0,0.95), 0 0 2px rgba(0,0,0,0.85)",
};

/** The board's mono type: both roles monospace, regular code weight. */
export const boardFont: ThemeInterface["font"] = {
	...typography,
	family: {
		// The board IS text: both roles read as its monospace stack.
		text: "'JetBrains Mono', 'Fira Code', ui-monospace, monospace",
		title: "'JetBrains Mono', 'Fira Code', ui-monospace, monospace",
	},
	weight: {
		...typography.weight,
		// Code stays regular weight regardless of the outer theme's headings.
		text: "400",
		// Group headers / counter badges are 600 in the board (JSDoc above).
		title: "600",
	},
	transform: {
		...typography.transform,
		// Code is never re-cased: the source must read exactly as written.
		text: "none",
	},
	// The board's own typographic scale (zone theme DATA — JSDoc above).
	sizes: {
		small: "10.5px",
		regular: "12px",
		large: "11px",
	},
};

/**
 * Every contract field of the board zone except `theme` — the shape a theme
 * completes with its own name. `themes/board.ts` adds `codeBoard`;
 * `themes/zones/pair.ts` spreads it and overrides the pair surface.
 */
export const boardSurface = {
	// The board's local stacking layers, on top of the base set (JSDoc above).
	zIndex: {
		...zIndexes,
		boardSurface: 1,
		boardPlate: 2,
		boardBadge: 3,
		boardAbove: 4,
	},
	// Zone border tokens: the board's 1px hairlines and 3px control radius.
	border: {
		radius: "3px",
		size: "1px",
	},
	shadows: boardShadows,
	animation,
	font: boardFont,
	elements,
	// Zone offsets: the board's 8px inner padding and 2px gaps.
	offsets: {
		...offsets,
		betweenElements: "2px",
		elementContent: "8px",
	},
	colors: boardColors,
	screens,
	effects: {
		...effects,
		// The board's captured disabled state (JSDoc above); hover/active/focus
		// stay inherited from the base theme (README §4.3).
		interaction: {
			...effects.interaction,
			disabled: "opacity: 0.4; cursor: default",
		},
	},
	geometry,
	variables,
} satisfies Omit<ThemeInterface, "theme">;
