import type { ReactElement } from "react";
import { ThemeProvider } from "styled-components";

import { codeBoard } from "@md-code/styles/themes";

import { Board } from "./board/index";
import type { BoardProps } from "./board/types";

/**
 * `CodeDiff` — the code-diff SECTION, living fully on the `@md` styles contract.
 *
 * It nests the `codeBoard` ZONE theme (README §2/§5.5): a code surface is its
 * own situation, so its `font.family.{text,title}` roles are the board's
 * monospace stack and its palette is the dark-editor preset. The board's styled
 * components read ONLY contract fields (`theme.colors…`, `theme.font…`,
 * `theme.zIndex…`, `theme.offsets…`) — there is no internal feature theme and no
 * bridge. A consumer that owns a different palette wraps the bare `Board` (or
 * this section) in its own `ThemeProvider`; the nearest provider is the source.
 */
export const CodeDiff = (props: BoardProps): ReactElement => (
	<ThemeProvider theme={codeBoard}>
		<Board {...props} />
	</ThemeProvider>
);

// The raw board and the board's public atoms stay available for consumers that
// own their palette explicitly (standalone use, exactly like the original).
export { Board } from "./board/index";
export { Actions } from "./components/Actions";
export { Chip, Toolbar, Legend } from "./components/atoms";
export { Typography } from "./components/styles";
export type { BoardProps, BoardState, BoardConfig } from "./board/types";
export type { Column, Row, Ribbon } from "./model/index";

export default CodeDiff;
