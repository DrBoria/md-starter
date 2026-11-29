import type { ThemeInterface } from "@md-code/styles/types";

const animation = {
	speed: {
		fast: "0.2s",
		normal: "0.3s",
		slow: "0.4s",
		pulse: "2s",
	},
	easing: {
		standard: "cubic-bezier(0.4, 0, 0.2, 1)",
		inOut: "ease-in-out",
		out: "ease-out",
		linear: "linear",
		spring: "cubic-bezier(0.175, 0.885, 0.32, 1.275)",
	},
} satisfies ThemeInterface["animation"];

export default animation;
