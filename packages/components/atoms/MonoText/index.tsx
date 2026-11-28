import React from "react";

import { MonoBox } from "./styles";

/**
 * A path, an id or a fragment printed so it reads as source, not prose: the
 * zone's `text` role is monospace (README §4.2 — there is no separate `code`
 * family), and long ids wrap instead of stretching the card.
 */
export const MonoText = ({ children, ...rest }: React.HTMLAttributes<HTMLElement>) => (
	<MonoBox {...rest}>{children}</MonoBox>
);
