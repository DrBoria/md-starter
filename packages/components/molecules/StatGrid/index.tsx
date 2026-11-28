import React from "react";

import { StatGridBox } from "./styles";

export interface StatGridProps {
	children?: React.ReactNode;
}

/**
 * The wrapper that turns a list of `atoms/Stat` cells into one strip: an
 * auto-fitting grid so the same markup reads as four columns on a wide page and
 * as two on a narrow one, without a media query (README §1: breakpoints are
 * `MediaProvider`'s business, not a component's).
 */
export const StatGrid = ({ children }: StatGridProps) => <StatGridBox>{children}</StatGridBox>;
