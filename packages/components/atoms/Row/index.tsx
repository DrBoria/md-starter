import React from "react";

import { RowBox } from "./styles";

/**
 * A horizontal row of labels, badges or small facts on one baseline, wrapping
 * when it narrows. Pure layout (README §4.4): the gap is the inner element
 * rhythm, so a row of chips reads as one group.
 */
export const Row = ({ children, ...rest }: React.HTMLAttributes<HTMLDivElement>) => (
	<RowBox {...rest}>{children}</RowBox>
);
