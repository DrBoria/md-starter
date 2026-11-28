import styled from "styled-components";

/**
 * A body cell: content on the table's section surface. The cell arranges, it
 * does not paint: a link atom inside keeps its own ink (its rule would
 * otherwise lose to this cell's descendant selector), and the underline alone
 * marks it. The cell's type stays the page's own unless the grid is a dense one
 * (the block below), so a table that says nothing about its rhythm reads as body
 * text.
 */
export const StyledTextCell = styled.div<{ $align?: "left" | "center" | "right"; $spanAll?: boolean }>`
	padding: ${({ theme }) => theme.offsets.elementContent};
	font-size: inherit;
	display: flex;
	align-items: center;
	justify-content: ${({ $align }) => ($align === "center" ? "center" : $align === "right" ? "flex-end" : "flex-start")};
	color: inherit;
	grid-column: ${({ $spanAll }) => ($spanAll ? "1 / -1" : "auto")};

	a {
		text-decoration: underline;
	}

	/*
	 * The dense row (a grid carrying the data-size attribute set to "small"): the
	 * cell's text takes the zone's regular step instead of the page's body size,
	 * which is what makes a long list dense without touching any other screen's
	 * cells. The attribute is the whole contract between a grid and its cells —
	 * the cell names no grid, so a cell outside such a grid stays as it is.
	 */
	[data-size="small"] & {
		font-size: ${({ theme }) => theme.font.sizes.regular};
	}
`;

/** A header cell: section content, underlined with the section content colour. */
export const StyledHeaderCell = styled.th<{ $align?: "left" | "center" | "right" }>`
	padding: ${({ theme }) => theme.offsets.elementContent};
	text-align: ${({ $align }) => $align || "left"};
	font-weight: ${({ theme }) => theme.font.weight.text};
	color: ${({ theme }) => theme.colors.sectionContent};
	border-bottom: ${({ theme }) => theme.border.size} solid ${({ theme }) => theme.colors.sectionContent};
`;

/**
 * The header cell of a table with `stickyHeader`: it rides with the page scroll.
 * Its layer is the named `overlay` layer — it covers the page content while it
 * is pinned, and stays under the `alert` layer.
 */
export const StickyHeaderCell = styled(StyledHeaderCell)`
	position: sticky;
	top: 0;
	z-index: ${({ theme }) => theme.zIndex.overlay};
`;

/** A text cell that truncates to a single line with an ellipsis. */
export const OneLineCell = styled(StyledTextCell)`
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
	display: block;
`;
