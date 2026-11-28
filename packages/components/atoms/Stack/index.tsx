import React from "react";

import { StackBox } from "./styles";

export interface StackProps extends React.HTMLAttributes<HTMLDivElement> {
	/**
	 * Let the stack take the spare width of the row it sits in (`flex: 1 1 auto`)
	 * and break a long word instead of pushing its neighbours out.
	 */
	$grow?: boolean;
}

/**
 * A vertical stack: the page's standard gap between blocks
 * (`offsets.betweenElements`). Pure layout — it paints nothing and owns no
 * colour (README §4.4), so every screen can lay its sections out with the same
 * rhythm instead of inventing gaps. With `$grow` it also takes the spare width
 * of the row it sits in.
 */
export const Stack = ({ $grow, children, ...rest }: StackProps) => (
	<StackBox $grow={$grow} {...rest}>
		{children}
	</StackBox>
);
