import type { ThemeInterface } from "@md-code/styles/types";

/**
 * A theme is inert data, but it is written as a call so a bundler can drop it:
 * every theme module writes its literal inside a factory: a `@__PURE__`-marked
 * `defineTheme(() => ({ … }))`. A consumer that imports one theme then drops
 * the unused theme's call together with the token tables its body closes over.
 * The factory argument is what makes that work — the body is not computed until
 * the (pure, annotation-carrying) call runs, so nothing is evaluated eagerly at
 * module level. Passing the theme object itself instead would compute every
 * spread before the call, and a bundler keeps those module-level effects,
 * dragging foreign tokens into the consumer's bundle.
 *
 * The body can be written in one line; it is written out because a helper that
 * only forwards to another function is a re-export, not a function.
 */
export const defineTheme = <T extends ThemeInterface>(make: () => T): T => {
	const theme = make();

	return theme;
};
