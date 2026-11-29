import type { ThemeInterface } from "@md-code/styles/types";

export const border = {
	radius: "var(--border-radius)",
	size: "var(--border-size)",
} satisfies ThemeInterface["border"];

const geometry = {
	shape: "none",
	imprint: "",
} satisfies ThemeInterface["geometry"];

export default geometry;
