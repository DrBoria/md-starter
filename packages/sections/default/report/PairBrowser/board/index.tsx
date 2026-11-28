// ── ONE PAIR, DRAWN ─────────────────────────────────────────────────────────
//
// The code-diff board applied to one pair and one mode. This file only renders:
// `view.ts` arranges the facts, `tokens.ts` paints the source, and the board owns
// the look. The pair zone theme is installed by the pair panel above, so a pair
// can be embedded in any page without repainting it (README §2/§6).

import { Board as CodeDiff } from "@md-code/sections/default/data-display/CodeDiff/board/index.js";
import { adaptLegacyBoard } from "@md-code/sections/default/data-display/CodeDiff/model/index.js";
import { gutterFor } from "@md-code/sections/default/report/model/gutter.js";
import type { SnapshotDeps } from "@md-code/sections/default/report/model/pair/snapshot/board.js";
import type { ReportPair } from "@md-code/sections/default/report/model/types.js";
import { defaultTokenize } from "@md-code/sections/default/report/PairBrowser/board/tokens.js";
import type { PairTokenize } from "@md-code/sections/default/report/PairBrowser/board/tokens.js";
import { viewOf } from "@md-code/sections/default/report/PairBrowser/view.js";
import type { PairEngine } from "@md-code/sections/default/report/PairBrowser/view.js";
import { pairTheme } from "@md/styles";
import React from "react";

export interface PairBoardProps {
	/** The pair on screen. */
	pair?: ReportPair;
	/** Its mode: the key the report's tab strip selected. */
	mode: string;
	/** How many lanes the mode leaves for the join: 3, 4 or 5. */
	gutter?: number;
	/** Whether every collapse is opened. */
	revealed?: boolean;
	/** The board reports a fold-button toggle; without it the state stays read-only. */
	onReveal?: (revealed: boolean) => void;
	/** A report's own highlighter; the default paints Prism tokens with the pair inks. */
	tokenize?: PairTokenize;
	/** The engine rules the snapshot boards cannot own (CSS comparison, similarity). */
	snapshotDeps?: SnapshotDeps;
	/** The modes the core cannot compute: a report hands its own engine in. */
	engine?: PairEngine;
}

/**
 * One pair of files, drawn: the mode's columns, the correspondence ribbons and the
 * board's own geometry.
 */
export const PairBoard = ({
	pair,
	mode,
	gutter,
	revealed = false,
	onReveal,
	tokenize = defaultTokenize,
	snapshotDeps,
	engine,
}: PairBoardProps) => {
	// The middle strip's two inks: the ribbon ink and the caption ink of the pair
	// zone. A model states the pieces, the zone says how they look (README §3.4).
	const view = viewOf(
		pair,
		mode,
		gutterFor(gutter ?? 3),
		{
			text: pairTheme.colors.status.ribbon.content,
			dim: pairTheme.colors.status.dim.content,
		},
		engine,
		snapshotDeps,
	);
	if (view === null) return null;

	const adapted = adaptLegacyBoard({ columns: [...view.columns], connections: view.connections, blocks: [] });
	// A corridor after EVERY column but the last: N columns → N−1 corridors. The
	// ribbons live in the corridor; with no corridor they would be painted behind
	// the columns and vanish.
	const corridors = view.columns.map((_, index) => (index < view.columns.length - 1 ? view.corridor : undefined));
	// A column id is a POSITION; the grammar lives in the column's PATH. The highlighter
	// therefore never sees a bare id, and a snapshot's middle strips — which are not
	// code at all — are announced by `view.plain`, not guessed from the id.
	const paths = new Map(view.columns.map((column) => [column.id, column.path]));
	const plain: PairTokenize = (text, column) => {
		const id = column ?? "";
		return view.plain.has(id) ? [{ text }] : tokenize(text, paths.get(id));
	};

	return (
		<CodeDiff
			key={mode}
			columns={adapted.columns}
			ribbons={adapted.ribbons}
			corridors={corridors}
			sync={view.sync}
			tokenize={plain}
			state={{ revealed }}
			events={
				onReveal === undefined
					? undefined
					: { "board:revealChange": (payload: { revealed: boolean }) => onReveal(payload.revealed) }
			}
			config={{ boardHeight: "68vh", fullMount: 120 }}
		/>
	);
};
