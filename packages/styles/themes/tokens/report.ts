import type { StatusPair, ThemeInterface } from "@md/styles/types";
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
 * The report zone's DATA (README §2, §3.4): the measured palette, type scale,
 * rhythm and interaction fragments of the report surface, expressed through
 * contract fields. A token table, not a theme — it has no `theme` key.
 *
 * The report theme (`themes/zones/report.ts`) and its PANEL level both compose
 * these tables instead of spreading one theme into the other: a spread of a
 * theme object survives tree-shaking as a side effect and keeps the whole
 * theme (its `theme: "report"` literal included) in any bundle that mentions
 * the panel.
 */
const MONO = "'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace";
const SANS = "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";

/** One hue at the three strengths a report surface reads (JSDoc above). */
const hue = (ink: string): StatusPair => ({
	background: `${ink}1f`,
	content: ink,
	paint: `${ink}55`,
});

/** Report `paper`/`text`/`panel`/`accent` plus the zone's own status vocabulary. */
export const reportColors = {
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
} satisfies ThemeInterface["colors"];

/** The report's type: monospace text, sans titles, 400/650, its own scale. */
export const reportFont: ThemeInterface["font"] = {
	...typography,
	family: {
		// The report reads as code: the `text` role is monospace, titles sans.
		text: MONO,
		title: SANS,
	},
	weight: {
		...typography.weight,
		text: "400",
		title: "650",
	},
	// The report's own typographic scale (zone theme DATA — JSDoc above).
	sizes: { small: "12px", regular: "12.5px", large: "15px" },
	// The report's tracking: dense monospace UI is set a hair loose, and a
	// component that needs more multiplies this (`Caption` ×3) — the value is
	// zone DATA, never a number typed into a style block (README §4.2).
	spacing: "0.2px",
};

/**
 * Every contract field of the report zone except `theme`. The report theme and
 * the panel level both spread it: the panel is the same zone, one surface up.
 */
export const reportSurface = {
	zIndex: zIndexes,
	// Zone border tokens: the report's 6px control radius and 1px hairlines.
	border: { radius: "6px", size: "1px" },
	shadows: {
		...shadows,
		// A panel is a flat lifted surface: no drop shadow (README §5.2).
		section: "none",
	},
	animation,
	font: reportFont,
	elements: {
		...elements,
		// The folder tree's column floor (the report's own measured width).
		sidebar: { width: "260px" },
	},
	// Zone offsets: one rhythm for the whole report (page/section/gap/inner).
	offsets: {
		...offsets,
		page: "16px",
		section: "16px",
		betweenElements: "12px",
		elementContent: "8px",
	},
	colors: reportColors,
	screens,
	effects: {
		...effects,
		interaction: {
			...effects.interaction,
			// A hovered row lifts onto the raised layer and keeps its underline off.
			hover: "background: #171f2e; text-decoration: none;",
			focus: "border-color: #3a4a64;",
		},
	},
	geometry,
	variables,
} satisfies Omit<ThemeInterface, "theme">;
