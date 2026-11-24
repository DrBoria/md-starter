import React from "react";

import { PageDot, PagePosition, PageStep, PagerRow } from "./Pagination.styles";

// The pager every long report list shares. The screens own the rows and the
// page size; this component only draws the position and reports page moves, so
// one control serves the pair list, the findings table and any future screen.

/** Where the reader is in a paginated list, and the page to move to. */
export type PaginationProps = {
	/** The page on screen, zero-based. */
	page: number;
	/** How many pages the list has (at least 1). */
	pageCount: number;
	/** Called with the zero-based page the reader asked for. */
	onChange: (page: number) => void;
};

/** «← prev · page X / Y · next →», with the ends disabled at the boundaries. */
export const Pagination = ({ page, pageCount, onChange }: PaginationProps) => (
	<PagerRow aria-label="pagination">
		<PageStep type="button" disabled={page <= 0} onClick={() => onChange(page - 1)}>
			«← prev
		</PageStep>
		<PageDot aria-hidden="true">·</PageDot>
		<PagePosition>
			page {page + 1} / {pageCount}
		</PagePosition>
		<PageDot aria-hidden="true">·</PageDot>
		<PageStep type="button" disabled={page >= pageCount - 1} onClick={() => onChange(page + 1)}>
			next →»
		</PageStep>
	</PagerRow>
);
