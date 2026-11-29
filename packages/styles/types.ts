import type { ReactNode } from "react";
import type { DefaultTheme } from "styled-components";

import type { ThemeElements, ThemeOffsets, ThemeScreens, ThemeVariables } from "./themes/contract/index";

/**
 * The theme contract: the single home of every type `@md-code/styles` publishes
 * (`ThemeInterface`, `StatusPair`, the status-key helpers) and of the prop types
 * its own helpers and provider read (`TFullWidth`, `ThemeProviderWrapperProps`).
 * TypeScript checks the theme's STRUCTURE — fields present, status keys legal —
 * never the CSS values: every CSS-bearing field is a plain `string`/`number`, and
 * the linter's resolver validates what a declaration actually reaches, per theme
 * (README §5.6). No value lists here.
 */

/**
 * One entry of the application-owned status map (README §3.4). FOUR channels:
 * `background` (the standing surface wash) and `content` (the ink ON it) are
 * required; `hot` (the focused wash of the ONE chain under the pointer) and
 * `paint` (the wash behind a standing text mark) are optional ZONE channels a
 * hand-tuned palette carries. Plain strings — the linter resolves their paint.
 */
export interface StatusPair {
	background: string;
	content: string;
	hot?: string;
	paint?: string;
}

/**
 * The status keys a given theme declares: a theme is a complete design context
 * with its own status map (README §2, §3.4), so the key set is a property of the
 * theme type. A component types its `$status`/`tone` prop through this.
 */
export type StatusKeyOf<TTheme> = TTheme extends {
	colors: { status?: infer TStatusMap };
}
	? keyof NonNullable<TStatusMap> & string
	: string;

/**
 * The status keys of the consuming application's `DefaultTheme` augmentation
 * (README §3.4): an app narrows it once and every prop typed through this helper
 * accepts exactly those keys; no augmentation keeps the open `string`.
 */
export type ThemeStatusKeys = StatusKeyOf<DefaultTheme>;

/**
 * The theme contract. `TStatus` is the union of status keys the theme's
 * `colors.status` map may contain; it defaults to `string`, so the library stays
 * open and the consuming app may narrow it (README §3.4).
 */
export interface ThemeInterface<TStatus extends string = string> {
	/** The theme's identity (`'base'`, `'viking'`), not a CSS value. */
	theme: string;

	zIndex: Record<string, number>;
	border: {
		/** A COMPLETE CSS length (`'4px'`, `var(--border-radius)`), never a bare number. */
		radius: string;
		/** A COMPLETE CSS length (`'1px'`, `var(--border-size)`), never a bare number. */
		size: string;
	};
	shadows: {
		/** A resting surface: card, section, control (README §5.2). */
		section: string;
		/** Everything that floats ABOVE the page: modals, toasts, tooltips (README §5.2). */
		notification: string;
		/** The only shadow placed on entityContent — a text-shadow (README §5.2). */
		content: string;
	};

	/** Motion rhythm (README §4.3): COMPLETE CSS durations/easings, written with no suffix. */
	animation: {
		speed: {
			/** Hover/focus (~0.2s), state/toggles (~0.3s), slower states (~0.4s), pulse loops (2s). */
			fast: string;
			normal: string;
			slow: string;
			pulse: string;
		};
		easing: {
			/** Default bezier; in/out pairs; `linear` loops; `spring` overshoots (ghost elements). */
			standard: string;
			inOut: string;
			out: string;
			linear: string;
			spring: string;
		};
	};

	colors: {
		section: string;
		sectionContent: string;
		overlay: string;
		overlayContent?: string;
		highlighted: string;
		highlightedContent: string;

		/**
		 * Application-owned statuses: an OPEN, OPTIONAL map from the consuming
		 * theme's own status keys to a surface/content pair. `styles` knows no key in
		 * it — a component reads `colors.status?.[key]?.background ?? colors.section`
		 * and falls back to the zone pair when absent (README §3.4, §5.1).
		 */
		status?: Partial<Record<TStatus, StatusPair>>;
	};

	effects: {
		/**
		 * The surface texture as ONE complete CSS value: a `background-image`, a
		 * `backdrop-filter` (`blur(...)`) or `'none'` (README §5.3).
		 */
		texture: string;
		/** Ready state fragments a component only attaches (README §4.3, §6). */
		interaction: {
			hover: string;
			active: string;
			focus: string;
			disabled: string;
		};
	};

	geometry: {
		/** The silhouette of an entity surface (README §5.4): `'none'`, `polygon(...)`. */
		shape: string;
		/**
		 * What the object IMPRINTS on its surroundings: a ready CSS fragment a
		 * component places into `::before`/`::after`. It is theme DATA computed from
		 * the theme's own values, never hardcoded (README §5.4).
		 */
		imprint: string;
	};

	font: {
		/** Family per role. There is no `code` role: a code surface is a ZONE theme
		 * whose `text` role IS monospace (README §5.5, §6). */
		family: {
			text: string;
			title: string;
		};
		/** Font weight per role (`'400'`, `'700'`), applied where that role is painted. */
		weight: {
			text: string;
			title: string;
		};
		/** `text-transform` per role (`'none'`, `'uppercase'`, …). */
		transform: {
			text: string;
			title: string;
		};
		sizes: {
			small: string;
			regular: string;
			large: string;
		};
		spacing: string;
	};

	/** The theme's own numbers and the COMPLETE CSS lengths they resolve to. */
	variables: ThemeVariables;
	screens: ThemeScreens;
	offsets: ThemeOffsets;
	elements: ThemeElements;
}

/** The theme a provider hands down — the contract read at its open default. */
export type Theme = ThemeInterface;

/**
 * Props of the package's `ThemeProvider`: a theme is a COMPLETE `ThemeInterface`
 * and the provider hands it down as is — it does not merge it with `baseTheme`.
 */
export interface ThemeProviderWrapperProps {
	children: ReactNode;
	theme: ThemeInterface;
}

/** `withOffsetsRight`/`withOffsetBottom`: the element's own extra rhythm (README §4.4). */
export type TWithBasicElementOffsets = {
	/** added offset right by multiplying theme baseOffset variable */
	$offsetRight?: boolean | number;
	/** added offset bottom by multiplying theme baseOffset variable */
	$offsetBottom?: boolean | number;
};

/** `withFullWidth`: let the element take the whole row. */
export type TFullWidth = {
	/** expand component into 100% width */
	$fullWidth?: boolean;
};

/** `withSpaceBetween`: push the element's children to the row's two ends. */
export type TWithSpaceBetween = {
	/** spread children to the opposite ends of the row */
	$spaceBetween?: boolean;
};
