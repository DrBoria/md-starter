import type { ThemeInterface } from "@md-code/styles/types";

const offsets = {
	page: "var(--page-offset)",
	section: "var(--offset-section)",
	betweenElements: "var(--offset-between-elements)",
	elementContent: "var(--offset-element-content)",
} satisfies ThemeInterface["offsets"];

export default offsets;
