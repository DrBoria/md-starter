import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { defineConfig } from "vite";

const rootDir = fileURLToPath(new URL(".", import.meta.url));

/**
 * One entry per public subpath declared in package.json `exports`.
 * Entry name MUST match the kebab-case subpath (`@md-code/components/<name>`).
 */
const libEntries: Record<string, string> = {
	// atoms
	icons: "atoms/Icons/index.tsx",
	logo: "atoms/Logo/index.tsx",
	avatar: "atoms/Avatar/index.tsx",
	"code-preview": "atoms/CodePreview/index.tsx",
	"circle-image": "atoms/CircleImage/index.tsx",
	"wide-image": "atoms/WideImage/index.tsx",
	"progress-bar": "atoms/ProgressBar/index.tsx",
	tooltip: "atoms/Tooltip/index.tsx",
	typography: "atoms/Typography/index.ts",
	loading: "atoms/Loading/index.tsx",
	validation: "atoms/Validation/index.tsx",
	calendar: "atoms/Calendar/index.tsx",
	form: "atoms/Form/index.ts",
	"form-label": "atoms/FormLabel/index.tsx",
	input: "atoms/Input/index.tsx",
	radio: "atoms/Radio/index.tsx",
	submit: "atoms/Submit/index.tsx",
	textarea: "atoms/Textarea/index.tsx",
	"text-checkbox": "atoms/TextCheckbox/index.tsx",
	"div-input": "atoms/DivInput/index.tsx",
	switch: "atoms/Switch/index.tsx",
	toggle: "atoms/Toggle/index.tsx",
	"conditional-wrapper": "atoms/ConditionalWrapper/index.tsx",
	containers: "atoms/Containers/index.tsx",
	separator: "atoms/Separator/index.tsx",
	breadcrumbs: "atoms/Breadcrumbs/index.tsx",
	header: "atoms/Header/index.tsx",
	link: "atoms/Link/index.tsx",
	stack: "atoms/Stack/index.tsx",
	row: "atoms/Row/index.tsx",
	surface: "atoms/Surface/index.tsx",
	empty: "atoms/Empty/index.tsx",
	"mono-text": "atoms/MonoText/index.tsx",
	"subtle-text": "atoms/SubtleText/index.tsx",
	"text-link": "atoms/TextLink/index.tsx",
	caption: "atoms/Caption/index.tsx",
	stat: "atoms/Stat/index.tsx",
	"status-text": "atoms/StatusText/index.tsx",
	chip: "atoms/Chip/index.tsx",
	"stat-grid": "molecules/StatGrid/index.tsx",
	pagination: "atoms/Pagination/index.tsx",
	tabs: "atoms/Tabs/index.tsx",
	"central-modal": "atoms/CentralModal/index.tsx",
	"full-screen-modal": "atoms/FullScreenModal/index.tsx",

	// molecules
	"score-pills": "molecules/ScorePills/index.tsx",
	"score-panel": "molecules/ScorePanel/index.tsx",
	"page-header": "molecules/PageHeader/index.tsx",
	"nav-tabs": "molecules/NavTabs/index.tsx",
	"diff-legend": "molecules/DiffLegend/index.tsx",
	button: "molecules/Button/index.tsx",
	badge: "molecules/Badge/index.tsx",
	"code-view": "molecules/CodeView/index.tsx",
	"code-view-tokenizer": "molecules/CodeView/tokenizer.ts",
	card: "molecules/Card/index.tsx",
	carousel: "molecules/Carousel/index.tsx",
	"status-label": "molecules/StatusLabel/index.tsx",
	table: "molecules/Table/index.tsx",
	"search-input": "molecules/SearchInput/index.tsx",
	select: "molecules/Select/index.tsx",
	"html-editor": "molecules/HtmlEditor/index.tsx",
	"token-input-field": "molecules/TokenInputField/index.tsx",
	"slider-field": "molecules/SliderField/index.tsx",
	"filter-bar": "molecules/FilterBar/index.tsx",

	// shared
	toasts: "shared/toasts/index.tsx",
	modals: "shared/modals/index.tsx",

	// non-component assets shipped as a module
	textures: "textures/index.tsx",

	// the legacy shared bundle, kept until its last consumer moves off it
	"report-ui": "shared/report-ui/index.ts",
};

const entry = Object.fromEntries(Object.entries(libEntries).map(([name, file]) => [name, resolve(rootDir, file)]));

export default defineConfig({
	build: {
		outDir: "dist",
		emptyOutDir: true,

		lib: {
			entry,
			formats: ["es"],
			fileName: (_format, entryName) => `${entryName}.js`,
		},

		rolldownOptions: {
			external: [
				/^react($|\/)/,
				/^react-dom($|\/)/,
				/^styled-components($|\/)/,
				// Published `@md-code/*` deps (utils + self subpaths) stay external.
				/^@md-code\//,
				// The theme contract is its own package: external, so ONE copy of the
				// themes lands in a product bundle instead of one per package that
				// draws with it. Every consumer declares `@md-code/styles` itself.
				/^@md\/styles($|\/)/,
				/^prismjs($|\/)/,
				/^prism-themes($|\/)/,
				/^lucide-react($|\/)/,
				/^react-icons($|\/)/,
				/^next($|\/)/,
				/^next-image-export-optimizer($|\/)/,
				/^@uiw\/react-textarea-code-editor($|\/)/,
				/^@apollo\//,
				/^recharts($|\/)/,
			],
			treeshake: true,
		},
	},
});
