import type { ThemeInterface } from "@md/styles/types";
import offsets, { basicOffset } from "./offsets.js";

const variables = {
	border: {
		size: 1,
		radius: basicOffset / 2,
	},
	header: {
		height: {
			mobile: 75,
			tablet: 100,
			desktop: 100,
		},
	},
	sidebar: {
		width: 250,
	},
	font: {
		weight: 500,
		lineHeight: 1,
	},

	offsets: {
		...offsets,
	},
} satisfies ThemeInterface["variables"];

export default variables;
