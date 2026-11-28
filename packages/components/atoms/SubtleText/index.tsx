import React from "react";

import { SubtleBox } from "./styles";

/**
 * A quiet aside beside a heading or under a number — a count, a hint, a
 * threshold. It is smaller than body text and drawn in the zone's faint chrome
 * ink, so it never competes with the fact it annotates.
 */
export const SubtleText = ({ children, ...rest }: React.HTMLAttributes<HTMLSpanElement>) => (
	<SubtleBox {...rest}>{children}</SubtleBox>
);
