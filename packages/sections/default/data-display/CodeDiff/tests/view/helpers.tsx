import type { ReactElement } from "react";
import { Board } from "@md/sections/default/data-display/CodeDiff/board/index.js";
import type { BoardProps, Column, Ribbon } from "@md/sections/default/data-display/CodeDiff/model/index.js";
import { defaultTheme } from "@md/sections/default/data-display/CodeDiff/styles/default.js";

// A minimal theme so the board renders in jsdom without a real palette. The
// semantic keys (duplicate/unique/…) carry the colours the board paints with.
export { defaultTheme as theme };

export const codeColumn = (id: string, lines: string[], extra: Partial<Column> = {}): Column => ({
	id,
	rows: lines.map((text, i) => ({ id: String(i + 1), plate: String(i + 1), text })),
	...extra,
});

/**
 * Renders the raw board for a view test: it supplies the default theme and lets
 * each test override any board prop. Kept as a plain helper so tests share one
 * palette without repeating it.
 */
export const renderBoard = (props: Partial<BoardProps> & { columns: Column[] }): ReactElement => {
	const theme = Object.assign({}, defaultTheme, props.theme);
	return <Board theme={theme} {...props} />;
};

export type { Ribbon };
