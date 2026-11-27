"use strict";

import React from "react";
import { ThemeProvider } from "styled-components";
import { Board as CodeDiff } from "@md-code/sections/code-diff/board";
import { adaptLegacyBoard } from "@md-code/sections/code-diff/model";
import { buildContractTheme } from "@md-code/component-uniqueness/report/user-report/src/domain/contract-theme.js";
import { tokenizerFor } from "@md-code/report-shared/syntax";

// ── THE BOARD ──────────────────────────────────────────────────────────────
//
// A thin adapter. The domain (board.js / snapshot-board.js) states the facts;
// code-diff's legacy adapter turns them into rows + ribbons. Two-column boards
// keep one corridor; five-column snapshot boards put a narrow corridor after
// every column but the last and scroll each snapshot beside its own code. The
// board reads its palette from the contract theme installed around it; the data
// tone keys ARE that theme's status keys, so no tone remap is needed.

const plainTokenizer = (text) => [{ text }];

/** The diff board adapter: legacy rows + ribbons fed to code-diff, reveal controlled. */
export const PairBoard = ({ board, corridor, reveal, onReveal, snapshot = false }) => {
	if (!board) return null;
	const { columns, ribbons } = adaptLegacyBoard(board);
	const contractTheme = buildContractTheme();
	const tokenize = (text, column) => {
		const col = board.columns[Number(column)];
		if (snapshot && col && col.id !== "0" && col.id !== "4") return plainTokenizer(text);
		return tokenizerFor(col?.path)(text);
	};
	const corridors = snapshot
		? columns.map((_, index) => (index < columns.length - 1 ? 70 : undefined))
		: [corridor, undefined];
	const sync = snapshot
		? [
				{ columns: ["1", "3"], axis: "xy" },
				{ columns: ["0", "4"], axis: "xy" },
				{ columns: ["0", "2", "4"], axis: "y" },
			]
		: [{ columns: columns.map((c) => c.id), axis: "xy" }];

	return (
		<ThemeProvider theme={contractTheme}>
			<CodeDiff
				columns={columns}
				ribbons={ribbons}
				corridors={corridors}
				sync={sync}
				fit="scroll"
				tokenize={tokenize}
				state={{ revealed: reveal }}
				events={onReveal === undefined ? undefined : { "board:revealChange": (p) => onReveal(p.revealed) }}
				config={{ boardHeight: "68vh", fullMount: 120 }}
			/>
		</ThemeProvider>
	);
};

export default PairBoard;
