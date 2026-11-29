import { createGlobalStyle } from "styled-components";
import { baseTheme } from "@md-code/styles/themes";

// The ONE theme object. Its shape is DERIVED here (`AppTheme`) and declared as
// styled-components' `DefaultTheme` below, so every styled template reads
// `p.theme.color.…` / `p.theme.space(…)` with the real types — no component
// re-declares the palette, and a key added here is typed everywhere at once.
//
// The object is TWO layers:
//
//   * the `@md` CONTRACT (`colors`, `border`, `offsets`, `elements`, `font.family`,
//     … from `baseTheme`) — the zone theme the shared sections/molecules read
//     (`@md-code/components` code view, `@md-code/sections` connections graph,
//     the report-ui atoms). A shared component never sees this file's legacy keys;
//     it sees the contract fields mapped below from the SAME palette.
//   * the report's LEGACY keys (`color`, `radius`, `space`, `font.mono/sans`) —
//     kept because the screens' own styled blocks read them. They are the app's
//     private vocabulary, not part of the design-system contract.
//
// The contract mapping is the report APPLICATION's data (its palette's name for
// the contract's zones), the same shape the three uniqueness reports carry as
// `reportTheme`. It lives here because this package is published on its own: it
// may depend on the published `@md-code/styles`, never on another report app.
const palette = {
	bg: "#0b0e14",
	panel: "#121722",
	panelAlt: "#161d2b",
	border: "#222c3c",
	borderStrong: "#31415a",
	text: "#d7dee8",
	textDim: "#95a1b3",
	textFaint: "#6b7788",
	accent: "#6ea8fe",
	structure: "#f0a35e",
	entity: "#b48ef0",
	rule: "#56c8a8",
	danger: "#ff6b6b",
	ok: "#4ade80",
	warn: "#fbbf24",
};

const radius = { sm: "6px", md: "10px", lg: "14px" };
const space = (n: number): string => `${n * 4}px`;
const MONO = "'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace";
const SANS = "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";

export const theme = {
	...baseTheme,
	theme: "report",
	color: palette,
	font: {
		...baseTheme.font,
		// legacy role keys, still read by the screens' own styled blocks
		mono: MONO,
		sans: SANS,
		// the contract's roles: the report is a code-centric zone, so its `text`
		// role IS monospace for the shared vocabulary (Mono, CodeView, graph)
		family: { text: MONO, title: SANS },
		weight: { text: "400", title: "650" },
		transform: { text: "none", title: "none" },
		sizes: { small: "12px", regular: "12.5px", large: "15px" },
		spacing: "0",
	},
	radius,
	space,
	colors: {
		...baseTheme.colors,
		section: palette.panel,
		sectionContent: palette.text,
		overlay: palette.panelAlt,
		highlighted: palette.accent,
		highlightedContent: palette.text,
		status: {
			// zone chrome: the hairline / the two caption inks
			edge: { background: palette.border, content: palette.border },
			dim: { background: palette.textDim, content: palette.textDim },
			faint: { background: palette.textFaint, content: palette.textFaint },
			// shared-vocabulary inks read by key (accent links, ok/warn marks)
			accent: { background: palette.accent, content: palette.accent },
			ok: { background: palette.ok, content: palette.ok },
			warn: { background: palette.warn, content: palette.warn },
			// graph vocabulary: a broken arrow, the "via" reach, the "same instance"
			error: { background: palette.danger, content: "#ff5c5c" },
			unique: { background: palette.rule, content: palette.rule },
			changed: { background: palette.structure, content: palette.structure },
			// the code view's ✓ / ✗ framing
			bad: { background: "rgba(255,107,107,0.10)", content: "#ff9a9a" },
			good: { background: "rgba(74,222,128,0.09)", content: "#8ce6a8" },
		},
	},
	border: { radius: radius.sm, size: "1px" },
	shadows: { ...baseTheme.shadows, section: "none" },
	offsets: {
		page: space(4),
		section: space(4),
		betweenElements: space(3),
		elementContent: space(2),
	},
	effects: {
		...baseTheme.effects,
		interaction: {
			...baseTheme.effects.interaction,
			hover: `background: ${palette.panelAlt}; text-decoration: none;`,
			focus: `border-color: ${palette.borderStrong};`,
		},
	},
	elements: {
		...baseTheme.elements,
		// the tree column floor (the old FoldersScreen styles value)
		sidebar: { width: "260px" },
	},
};

// The theme's own shape, derived from the ONE object above. Redeclaring each
// member with its DERIVED type (`AppTheme["…"]`) is what types `p.theme` in
// every styled template across the app (module augmentation — the library's
// documented hook). The members are restated, not copied: each reads its type
// from `AppTheme`, so a change to the object above flows through everywhere.
export type AppTheme = typeof theme;

declare module "styled-components" {
	// eslint-disable-next-line @typescript-eslint/no-empty-object-type
	export interface DefaultTheme extends AppTheme {}
}

// One colour per ACTION KIND, assigned by the order the config declares them
// in — so `import`/`call`/`mutate`/`read` or `emit`/`dispatch` need no table here.
// The same map colours the arrows, the legend buttons and the tree markers.
const KIND_PALETTE = ["#6ea8fe", "#56c8a8", "#f0a35e", "#b48ef0", "#ffd166", "#f78c6c", "#7fdbca", "#ff9ecb"];

export const kindColors = (kinds: readonly string[] = []): Record<string, string> =>
	Object.fromEntries(kinds.map((kind, i) => [kind, KIND_PALETTE[i % KIND_PALETTE.length]]));

const CATEGORY_COLORS: Record<string, string> = {
	structure: theme.color.structure,
	entity: theme.color.entity,
	rule: theme.color.rule,
};

export const categoryColor = (category: string): string => CATEGORY_COLORS[category] ?? theme.color.accent;

export const GlobalStyle = createGlobalStyle`
	*, *::before, *::after { box-sizing: border-box; }
	html, body, #root { height: 100%; }
	body {
		margin: 0;
		background: ${(p) => p.theme.color.bg};
		color: ${(p) => p.theme.color.text};
		font-family: ${(p) => p.theme.font.sans};
		font-size: 14px;
		line-height: 1.5;
		-webkit-font-smoothing: antialiased;
	}
	code, pre { font-family: ${(p) => p.theme.font.mono}; }
	::selection { background: ${(p) => p.theme.color.accent}44; }
	::-webkit-scrollbar { width: 10px; height: 10px; }
	::-webkit-scrollbar-thumb { background: ${(p) => p.theme.color.borderStrong}; border-radius: 8px; }
	::-webkit-scrollbar-track { background: transparent; }
	button { font-family: inherit; }

	/* highlight.js tokens (only the grammars we ship) */
	.hljs { color: #c8d3e0; background: transparent; }
	.hljs-comment, .hljs-quote { color: #5f6b7d; font-style: italic; }
	.hljs-keyword, .hljs-selector-tag, .hljs-literal, .hljs-section { color: #c792ea; }
	.hljs-string, .hljs-regexp, .hljs-addition, .hljs-attribute { color: #a5e075; }
	.hljs-number, .hljs-symbol, .hljs-bullet, .hljs-variable { color: #f78c6c; }
	.hljs-title, .hljs-title.class_, .hljs-title.function_, .hljs-name { color: #82aaff; }
	.hljs-type, .hljs-built_in, .hljs-class .hljs-title { color: #ffcb6b; }
	.hljs-attr, .hljs-property, .hljs-selector-attr { color: #7fdbca; }
	.hljs-meta, .hljs-tag { color: #89ddff; }
	.hljs-deletion { color: #ff6b6b; }
`;
