import React from "react";

import { HeaderLine, HeaderTitle } from "./styles";

export interface PageHeaderProps {
	/** The page title (the repository, the page's subject). */
	title: React.ReactNode;
	/** Anything that belongs on the title's baseline: chips, a run summary. */
	aside?: React.ReactNode;
}

/**
 * The line at the top of a page: its title and the facts beside it, on one
 * baseline over a hairline. It owns the line, not the page frame — the padding a
 * page puts around it is that page's own block (README §3.2: a component draws
 * its own shape, its container draws the space around it).
 */
export const PageHeader = ({ title, aside }: PageHeaderProps) => (
	<HeaderLine>
		<HeaderTitle>{title}</HeaderTitle>
		{aside}
	</HeaderLine>
);
