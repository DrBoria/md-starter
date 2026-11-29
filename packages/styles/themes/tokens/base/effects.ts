import type { ThemeInterface } from "@md-code/styles/types";

const effects = {
	texture: "none",

	interaction: {
		hover: "",
		active: "",
		focus: "",
		disabled: "opacity: 0.5; cursor: not-allowed",
	},
} satisfies ThemeInterface["effects"];

export default effects;
