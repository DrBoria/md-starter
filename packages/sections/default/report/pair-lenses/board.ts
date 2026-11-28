// ── THE CORRESPONDENCE BOARD ────────────────────────────────────────────────
//
// A util pair is compared by RANGES the findings payload carries: every mode is
// two source columns (the app's util, the canonical's) plus the lanes the payload
// names for that mode. Two modes replace the middle of the board — `ast` puts the
// two trees and the match column between the code, `controlFlow` puts the
// numbered strip of branch steps — and the rest draw the two columns with the
// correspondence lines of `connections`/`structureConnections`.
//
// This is the uu engine: it lives in `./report/pair-lenses` because a report that
// compares components (a snapshot) or entities (a link table) never draws it.

import type { LegacyColumn, LegacyConnection } from "@md-code/sections/default/data-display/CodeDiff/model/index.js";
import type { LaneConnection, LaneKey } from "@md-code/sections/default/report/model/lanes/correspondence.js";
import { correspondencesOf } from "@md-code/sections/default/report/model/lanes/correspondence.js";
import type { FlowInk, FlowView } from "@md-code/sections/default/report/model/lanes/flow.js";
import { flowOf } from "@md-code/sections/default/report/model/lanes/flow.js";
import { astColumnsOf, astConnectionsOf } from "@md-code/sections/default/report/model/lanes/ast.js";
import type { PaintedColumn, PaintedMark } from "@md-code/sections/default/report/model/pair/marks.js";
import { columnOf } from "@md-code/sections/default/report/model/lanes/paint.js";
import type { ReportPair, ReportPairRow } from "@md-code/sections/default/report/model/types.js";
import type { LaneLike, PairBoardView, PairLanesContext } from "@md-code/sections/default/report/PairBrowser/view.js";
import { legacyConnections } from "@md-code/sections/default/report/PairBrowser/view.js";

const AST_PLAIN = new Set(["1", "2", "3"]);

const LANE_KEY: Readonly<Record<string, LaneKey>> = {
	structure: "structureConnections",
	controlFlow: "controlFlowConnections",
};

/** A pair's rows, flattened: a nested row's inner lines are the real ones. */
const flattenRows = (pair: ReportPair | undefined): readonly ReportPairRow[] => {
	const flat: ReportPairRow[] = [];
	for (const row of pair?.rows ?? []) {
		if (row.type === "fold") continue;
		if (row.rows) {
			for (const inner of row.rows) flat.push(inner);
			continue;
		}
		flat.push(row);
	}

	return flat;
};

/** The board of a pair compared by correspondence ranges, for one mode. */
export const lanesOf = (pair: ReportPair, mode: string, { gutter, ink }: PairLanesContext): PairBoardView => {
	const laneKey = LANE_KEY[mode] ?? "connections";
	const { connections, chosen } = correspondencesOf(pair, laneKey);
	const rows = flattenRows(pair);
	const meta = pair.columns ?? [];
	const ast = mode === "ast" ? pair.analysis?.ast : null;
	const paintNames = mode === "signature";

	// The payload's own ranges for this tab: the construct each lane is about,
	// keyed by column and line, so a row paints exactly what the engine pointed at.
	const laneMarks = new Map<string, PaintedMark[]>();
	const lanesOfAst: readonly LaneLike[] | null = ast ? astConnectionsOf(pair) : null;
	for (const conn of lanesOfAst ?? connections) {
		for (const mark of conn.marks ?? []) {
			const key = `${mark.column}\u0000${String(mark.line)}`;
			laneMarks.set(key, [...(laneMarks.get(key) ?? []), { from: mark.from, to: mark.to }]);
		}
	}
	const flow: FlowView | null = mode === "controlFlow" && !ast ? flowOf(pair, chosen, ink as FlowInk) : null;
	const marksAtFor = (column: string): ((line: string | number | undefined) => readonly PaintedMark[]) | null =>
		mode === "signature"
			? null
			: flow !== null
				? flow.marksAt(column)
				: (line) => laneMarks.get(`${column}\u0000${String(line)}`) ?? [];
	// A number belongs ABOVE the row it counts; the payload positions it, the board
	// draws it. A tree and a signature count nothing.
	const notesAtFor = (
		column: string,
	): ((id: string) => readonly { from: number; text: string; title?: string }[]) | null =>
		mode === "signature" || mode === "ast" ? null : (id) => pair.notes?.[mode]?.[column]?.[String(id)] ?? [];

	const source = meta.map((_, index) =>
		columnOf(rows, index, meta.length, pair, chosen, paintNames, marksAtFor(String(index)), notesAtFor(String(index))),
	);
	const columns: readonly PaintedColumn[] = ast
		? astColumnsOf(rows, pair, chosen, marksAtFor)
		: flow?.column == null
			? source
			: [{ ...source[0], ratio: 2 }, flow.column, { ...source[1], ratio: 2 }];
	const lanes: readonly LaneLike[] | readonly LaneConnection[] =
		lanesOfAst !== null
			? lanesOfAst
			: flow === null
				? connections
				: [...flow.connections, ...connections.filter((conn: LaneConnection) => conn.tone === "differs")];
	// The trees scroll together on BOTH axes; each code column scrolls with its own
	// side; a tree never drags code sideways.
	const sync = ast
		? [
				{ columns: ["1", "3"], axis: "xy" as const },
				{ columns: ["0", "4"], axis: "xy" as const },
				{ columns: ["0", "2", "4"], axis: "y" as const },
			]
		: [{ columns: (columns as readonly LegacyColumn[]).map((column) => column.id), axis: "xy" as const }];

	return {
		columns,
		connections: legacyConnections(lanes as readonly LaneLike[]) as readonly LegacyConnection[],
		corridor: ast ? 70 : flow === null ? gutter : Math.min(gutter, 110),
		plain: ast ? AST_PLAIN : new Set<string>(),
		sync,
	};
};
