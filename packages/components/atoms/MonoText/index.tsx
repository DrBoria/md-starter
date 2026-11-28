import React from "react";

import { MonoBox } from "./styles";

export interface MonoTextProps extends React.HTMLAttributes<HTMLElement> {
	/**
	 * `default` is the section ink; `dim` and `faint` are the zone's two chrome
	 * inks for a secondary fragment — `dim` for an untouched value, `faint` for
	 * the quietest one (the path under a name).
	 */
	$tone?: "default" | "dim" | "faint";
	/**
	 * The type step: `regular` is the zone's body step; `small` is the dense step
	 * a table row uses for the fragment under a name.
	 */
	$size?: "regular" | "small";
	/** The element the fragment is printed as (default `code`); `p` for a paragraph of source text. */
	as?: React.ElementType;
}

/**
 * A path, an id or a fragment printed so it reads as source, not prose: the
 * zone's `text` role is monospace (README §4.2 — there is no separate `code`
 * family), and long ids wrap instead of stretching the card.
 */
export const MonoText = ({ $tone = "default", $size = "regular", children, ...rest }: MonoTextProps) => (
	<MonoBox $tone={$tone} $size={$size} {...rest}>
		{children}
	</MonoBox>
);
