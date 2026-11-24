import type { ReactElement } from "react";
import { ThemeProvider } from "styled-components";
import { codeBoard } from "@md/styles/themes";
import { Board } from "@md-code/sections/default/data-display/CodeDiff/board/index.js";
import type { BoardProps, Column, Ribbon } from "@md-code/sections/default/data-display/CodeDiff/model/index.js";

// The board reads the nearest `@md` contract theme; the tests install the
// committed `codeBoard` zone theme around it, exactly like the section does.
export { codeBoard as theme };

export const codeColumn = (id: string, lines: string[], extra: Partial<Column> = {}): Column => ({
	id,
	rows: lines.map((text, i) => ({ id: String(i + 1), plate: String(i + 1), text })),
	...extra,
});

/**
 * Renders the raw board for a view test: it wraps it in the `codeBoard`
 * `ThemeProvider` (the palette the board reads) and lets each test override any
 * board prop.
 */
export const renderBoard = (props: Partial<BoardProps> & { columns: Column[] }): ReactElement => (
	<ThemeProvider theme={codeBoard}>
		<Board {...props} />
	</ThemeProvider>
);

export type { Ribbon };

