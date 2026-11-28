import type { ReactNode } from "react";
import React from "react";

import { StyledTextCell } from "./styles.js";

interface ContentCellProps {
	/** What the cell shows: an atom, a line of text, a fragment of the design system. */
	children: ReactNode;
	align?: "left" | "center" | "right";
	/** Stretch the cell across every column of the row (a placeholder, a message). */
	$spanAll?: boolean;
}

/** A cell of a table row: the caller decides what goes in it. */
const ContentCell = ({ children, align, $spanAll }: ContentCellProps) => {
	return (
		<StyledTextCell $align={align} $spanAll={$spanAll}>
			{children}
		</StyledTextCell>
	);
};

export default ContentCell;
