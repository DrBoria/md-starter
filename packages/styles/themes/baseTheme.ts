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

export const getZIndex = (name: keyof typeof zIndexes) => zIndexes[name];

/**
 * The abstract base theme: every contract field with a neutral value. It is
 * COMPOSED from the token tables under `tokens/` — a derived theme imports the
 * table it words differently instead of this object, so importing one theme
 * never drags the base theme (and its `theme: "base"`) into a consumer bundle.
 */
const base = /* @__PURE__ */ defineTheme(() => ({
	theme: "base",

	zIndex: zIndexes,
	border,
	shadows,
	animation,
	font: typography,
	elements,
	offsets,
	colors,
	screens,
	effects,
	geometry,
	variables,
} satisfies ThemeInterface));

export default base;
