import React from "react";

import { StackBox } from "./styles";

/**
 * A vertical stack: the page's standard gap between blocks
 * (`offsets.betweenElements`). Pure layout — it paints nothing and owns no
 * colour (README §4.4), so every screen can lay its sections out with the same
 * rhythm instead of inventing gaps.
 */
export const Stack = ({ children, ...rest }: React.HTMLAttributes<HTMLDivElement>) => (
	<StackBox {...rest}>{children}</StackBox>
);
