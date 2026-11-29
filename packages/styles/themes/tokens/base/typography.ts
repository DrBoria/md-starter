import type { ThemeInterface } from "@md-code/styles/types";

const typography = {
	family: {
		text: "Norse",
		title: "Norse",
	},
	weight: {
		text: "400",
		title: "700",
	},
	transform: {
		text: "none",
		title: "none",
	},
	sizes: {
		small: "0.875rem",
		regular: "1rem",
		large: "1.25rem",
	},
	spacing: "0.1em",
} satisfies ThemeInterface["font"];

export default typography;
