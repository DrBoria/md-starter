import React from "react";

import { CaptionBox } from "./styles";

/**
 * The uppercase caption under a number or above a group: one small step of the
 * zone's scale, the zone's dim chrome ink, and the zone's tracking tripled so
 * short words stay legible in capitals. Casing is the caption's own semantic
 * (a caption IS a label), as in the design system's badge (README §4.2).
 */
export const Caption = ({ children, ...rest }: React.HTMLAttributes<HTMLDivElement>) => (
	<CaptionBox {...rest}>{children}</CaptionBox>
);
