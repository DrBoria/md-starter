import React from "react";

import { SubtleBox } from "./styles";

export interface SubtleTextProps extends React.HTMLAttributes<HTMLSpanElement> {
	/**
	 * Let the aside take the spare width of a row (`flex: 1 1 auto`) and break a
	 * long word instead of pushing its neighbours out — the flexible middle of a
	 * line whose other items keep their size.
	 */
	$grow?: boolean;
}

/**
 * A quiet aside beside a heading or under a number — a count, a hint, a
 * threshold. It is smaller than body text and drawn in the zone's faint chrome
 * ink, so it never competes with the fact it annotates. With `$grow` it also
 * takes the spare width of the row it sits in.
 */
export const SubtleText = ({ $grow, children, ...rest }: SubtleTextProps) => (
	<SubtleBox $grow={$grow} {...rest}>
		{children}
	</SubtleBox>
);
