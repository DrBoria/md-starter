import React from "react";

import { PageDot, PagePosition, PageStep, PagerRow } from "./styles";

export interface PagerProps {
	/** The page on screen, zero-based. */
	page: number;
	/** How many pages the list has (at least one). */
	pageCount: number;
	/** Called with the zero-based page the reader asked for. */
	onChange: (page: number) => void;
}

/**
 * The pager every long list shares: «← prev · page X / Y · next →», with the ends
 * disabled at the boundaries. The list owns its rows and page size; this control
 * only draws the position and announces page moves.
 *
 * It is not `atoms/Pagination`: that atom is a row of numbered page buttons for a
 * short list, while a list of a thousand rows needs the position written out and
 * two ends, so the two shapes are separate components (README §3.2).
 */
export const Pager = ({ page, pageCount, onChange }: PagerProps) => (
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
