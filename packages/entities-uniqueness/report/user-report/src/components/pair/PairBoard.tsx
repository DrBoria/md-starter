"use strict";

import React from "react";
import { ThemeProvider } from "styled-components";
import { Board as CodeDiff } from "@md-code/sections/code-diff/board";
import { adaptLegacyBoard } from "@md-code/sections/code-diff/model";
import { buildContractTheme } from "@md-code/entities-uniqueness/report/user-report/src/domain/contract-theme.js";
import { tokenizerFor } from "@md-code/report-shared/syntax";

// ── THE BOARD ──────────────────────────────────────────────────────────────
//
// A thin adapter. The domain (domain/board.js) states the facts; code-diff's
// legacy adapter turns them into rows + ribbons, and the board draws them. Reveal
// is controlled through the events map, so the owner's chip and the board agree.
// The board reads its palette from the contract theme installed around it; the
// data tone keys (same/differs/added/removed) ARE that theme's status keys, so
// no tone remap is needed.

/** The diff board adapter: legacy rows + ribbons fed to code-diff, reveal controlled. */
export const PairBoard = ({ board, corridor, reveal, onReveal }) => {
	if (!board) return null;
	const { columns, ribbons } = adaptLegacyBoard(board);
	const contractTheme = buildContractTheme();
	const tokenize = (text, column) => tokenizerFor(board.columns[Number(column)]?.path)(text);

	return (
		<ThemeProvider theme={contractTheme}>
			<CodeDiff
				columns={columns}
				ribbons={ribbons}
				corridors={[corridor, undefined]}
				sync={[{ columns: ["0", "1"], axis: "xy" }]}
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
