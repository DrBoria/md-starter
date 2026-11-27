import styled from "styled-components";
import type { BoardProps } from "./types.js";

/**
 * The board's grid chrome: the frame, a column cell, and a corridor. Pure layout
 * — no interaction logic. Extracted so the composition root stays a thin wiring
 * component.
 */

export const Frame = styled.div<{ $template: string; $height?: string | undefined }>`
	position: relative;
	display: grid;
	grid-template-columns: ${({ $template }) => $template};
	grid-template-rows: ${({ $height }) => ($height === undefined ? "auto" : "minmax(0, 1fr)")};
	align-items: ${({ $height }) => ($height === undefined ? "start" : "stretch")};
	width: 100%;
	min-width: 0;
	${({ $height }) => ($height === undefined ? "" : `height: ${$height};`)}
	/* The frame stays at the ROWS' height (or the configured boardHeight).
	   Ribbon slots are packed INSIDE the row band (the band never grows), so
	   nothing paints outside the frame and the code columns own the only
	   scroll — the backdrop is a fixed overlay repainted at live positions. */
	overflow: hidden;
	font-family: ${({ theme }) => theme.font.family.text};
	font-size: ${({ theme }) => theme.font.sizes.regular};
	background: ${({ theme }) => theme.colors.section};
`;

/** A column cell: the measured box the pane renders into. */
export const Cell = styled.div<{ $cap: boolean; $bounded: boolean; $zPlate: number }>`
	position: relative;
	z-index: ${({ $zPlate }) => $zPlate};
	min-width: 0;
	${({ $bounded }) => ($bounded ? "height: 100%; min-height: 0; overflow: hidden;" : "")}
	${({ $cap, $bounded }) => ($cap && !$bounded ? "height: 0; min-height: 100%;" : "")}
`;

/** The corridor between columns: hosts connector actions, and stays
 *  click-through so the ribbon beneath it keeps hover/click. */
export const Corridor = styled.div`
	min-width: 0;
	position: relative;

	/* The corridor must NOT block the ribbon beneath it: the SVG layer (z-index 1)
	   owns hover/click on the band. Only the action holders inside re-enable
	   pointer events, so the ribbon stays interactive everywhere else. */
	pointer-events: none;
`;

/** One column's grid width: a ratio, a fixed width, or an equal share. */
const widthOf = (column: BoardProps["columns"][number]): string => {
	if (column.ratio !== undefined) return `${column.ratio}fr`;
	if (column.width === undefined) return "minmax(0, 1fr)";
	return `${column.width}px`;
};

/** The grid template: a width per column plus a corridor after some of them. */
export const templateOf = (props: BoardProps): string =>
	props.columns
		.map((column, index) => {
			const width = widthOf(column);
			const corridor = props.corridors?.[index];
			if (corridor === undefined) return width;
			return props.fit === "rubber" ? `${width} minmax(0, ${corridor}px)` : `${width} ${corridor}px`;
		})
		.join(" ");
