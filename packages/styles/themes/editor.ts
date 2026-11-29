import type { ThemeInterface } from "@md-code/styles/types";
import { defineTheme } from "./contract/defineTheme";
import animation from "./tokens/base/animation";
import colors from "./tokens/base/colors";
import effects from "./tokens/base/effects";
import offsets from "./tokens/base/offsets";
import shadows from "./tokens/base/shadows";
import geometry, { border } from "./tokens/base/shape";
import typography from "./tokens/base/typography";
import elements from "./tokens/elements";
import screens from "./tokens/screens";
import variables from "./tokens/variables";
import zIndexes from "./tokens/zIndexes";

/**
 * A ZONE theme for the code-editing situation (README §2): a complete design
 * context for a code surface, not a colour preference. A component nests a
 * `ThemeProvider` around its code zone and the whole subtree resolves its
 * contract fields against this theme.
 *
 * The code surface IS text, so both font roles resolve to monospace — the
 * contract has no `code` family anymore, a code zone is exactly what a zone
 * theme is for (README §5.5, §6). It is neutral: everything except the
 * typography is inherited from the abstract `baseTheme`, so no new contract
 * fields are invented here.
 */
const codeEditor = /* @__PURE__ */ defineTheme(() => ({
	theme: "codeEditor",
	zIndex: zIndexes,
	border,
	shadows,
	animation,
	font: {
		...typography,
		family: {
			// The code surface is text: both roles read as monospace.
			text: "monospace",
			title: "monospace",
		},
		weight: {
			...typography.weight,
			// Code stays regular weight regardless of the outer theme's headings.
			text: "400",
		},
		transform: {
			...typography.transform,
			// Code is never re-cased: the source must read exactly as written.
			text: "none",
		},
	},
	elements,
	offsets,
	colors,
	screens,
	effects,
	geometry,
	variables,
} satisfies ThemeInterface));

export default codeEditor;
