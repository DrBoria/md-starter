/**
 * The contract's VALUE GROUPS: the shapes of `ThemeInterface.variables/screens/
 * offsets/elements` — the fields that carry a theme's own numbers and the
 * complete CSS values derived from them.
 *
 * They live next to the themes, not in `types.ts`, because they are what a
 * THEME fills in: `types.ts` says which groups the contract has, this module
 * says what each group holds (README §5.5).
 */

/**
 * Numeric sources for the values the root stylesheet writes into CSS
 * (`packages/styles/theme-provider/styles.ts`, `GlobalStyles.ts`): the provider
 * appends the unit, so a stylesheet never carries a bare number of its own
 * (README §1.3, §5.5).
 */
export interface ThemeVariables {
	border: {
		radius: number;
		size: number;
	};
	header: {
		height: {
			mobile: number;
			tablet: number;
			desktop: number;
		};
	};
	/** Numeric source of `--sidebar-width`. */
	sidebar: {
		width: number;
	};
	/** The document's base typography: `font-weight`/`line-height` of `html, body`. */
	font: {
		weight: number;
		lineHeight: number;
	};
	offsets: {
		section: {
			mobile: number;
			tablet: number;
			desktop: number;
		};
		betweenElements: {
			mobile: number;
			tablet: number;
			desktop: number;
		};
		elementContent: {
			mobile: number;
			tablet: number;
			desktop: number;
		};
	};
}

/** The device breakpoints (media queries) a theme is designed against. */
export interface ThemeScreens {
	// `device` is a media-query expression (`(min-width: 320px)`), not a
	// CSS value; the numbers are its inputs.
	mobile: { device: string; height: number; width: number };
	tablet: { device: string; height: number; width: number };
	desktop: { device: string; height: number; width: number };
}

/** The rhythm (README §1.2): COMPLETE CSS lengths, so a component writes no suffix. */
export interface ThemeOffsets {
	page: string;
	section: string;
	betweenElements: string;
	elementContent: string;
}

/** The named elements a theme styles once; each is a COMPLETE CSS length. */
export interface ThemeElements {
	header: {
		height: string;
	};
	form: {
		height: string;
		minWidth: string;
	};
	icons: {
		height: string;
		width: string;
		radius: string;
	};
	modal: {
		width: string;
		height: string;
	};
	sidebar: {
		width: string;
	};
}
