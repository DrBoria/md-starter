import type { ThemeInterface } from "@md/styles/types";
import { defineTheme } from "./contract/defineTheme.js";
import animation from "./tokens/base/animation.js";
import colors from "./tokens/base/colors.js";
import effects from "./tokens/base/effects.js";
import offsets from "./tokens/base/offsets.js";
import shadows from "./tokens/base/shadows.js";
import geometry, { border } from "./tokens/base/shape.js";
import typography from "./tokens/base/typography.js";
import elements from "./tokens/elements.js";
import screens from "./tokens/screens.js";
import variables from "./tokens/variables.js";
import zIndexes from "./tokens/zIndexes.js";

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
