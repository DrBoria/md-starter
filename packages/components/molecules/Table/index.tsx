import type { ReactNode } from "react";
import React from "react";

import type { TOption } from "@md-code/components/select";
import { Select } from "@md-code/components/select";
import { Pagination } from "@md-code/components/pagination";

import { StickyHeaderCell, StyledHeaderCell } from "./TableCels/styles.js";
import { Grid, PaginationContainer, Scroll } from "./styles.js";

/** The cells are the table's own public surface: a row is built from them. */
export { ContentCell } from "./TableCels/index.js";

interface HeaderColumn {
	text: string;
	align?: "left" | "center" | "right";
	sort?: () => void;
	isSortable?: boolean;
}

type TTableContainerProps = {
	pagination?: {
		current: number;
		totalPages: number;
		changePage: (newPage: number) => void;
	};
	rowsPerPage?: {
		options: TOption[];
		current: number;
		changeElementsPerPage: (elementsPerPage: number) => void;
	};
	headerCols?: HeaderColumn[];
	colsTemplate: string;
	/** Put the grid in its own horizontal scroll box, so a wide table never breaks its panel. */
	scroll?: boolean;
	/** Ride the header at the top of the scroll box while the body scrolls. */
	stickyHeader?: boolean;
	/**
	 * The row rhythm: `regular` is the page's body size, `small` the dense table
	 * a long list uses (tighter cells, the zone's regular type step).
	 */
	size?: "regular" | "small";
	children: ReactNode;
};

const TableContainer = ({
	children,
	headerCols,
	colsTemplate,
	pagination,
	rowsPerPage,
	scroll = false,
	stickyHeader = false,
	size = "regular",
}: TTableContainerProps) => {
	const handleChangeRowsPerPage = (option: TOption | null) => {
		if (option) {
			rowsPerPage?.changeElementsPerPage(Number(option.value));
		}
	};

	const HeaderCell = stickyHeader ? StickyHeaderCell : StyledHeaderCell;

	const grid = (
		<Grid $colsTemplate={colsTemplate} data-size={size}>
			{/* Table Head */}
			{headerCols?.map(({ text, sort = () => {}, isSortable, align }) => (
				<HeaderCell key={text} onClick={sort} $align={align} className="header-cell">
					{text}
					{isSortable && "⟠"}
				</HeaderCell>
			))}

			{/* Table Content (table cells will be here) */}
			{children}
		</Grid>
	);

	return (
		<div>
			{scroll ? <Scroll>{grid}</Scroll> : grid}

			{(pagination || rowsPerPage) && (
				<PaginationContainer>
					{/* Pagination with arrows */}
					{pagination && (
						<Pagination
							totalPages={pagination.totalPages}
							currentPage={pagination.current}
							onPageChange={(curr) => pagination.changePage(curr)}
						/>
					)}

					{/* Dropdawn for selction rows per page */}
					{rowsPerPage && (
						<Select value={rowsPerPage.options[0]} options={rowsPerPage.options} onChange={handleChangeRowsPerPage} />
					)}
				</PaginationContainer>
			)}
		</div>
	);
};

export default TableContainer;
