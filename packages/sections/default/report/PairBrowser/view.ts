// ── THE FACTS OF ONE MODE ───────────────────────────────────────────────────
//
// This file is the ADAPTER between the pair model and the code-diff board: it
// asks the report's engine for one mode's facts, already arranged into columns
// and ribbons, and states the geometry the board does not derive from them
// itself. The board decides how a band, a corridor, a join and a number plate
// look; the zone theme decides every colour, and nothing here names one.
//
// A mode is a KEY, not a sentence: the report names its modes and the engine
// answers for them. The three answers this contract knows are the ones the
// reports actually draw — a five-column snapshot board, a two-column board of a
// link table, and a board of correspondence lanes. A report brings the one its
// domain has and never downloads the others.

import type {
	LegacyColumn,
	LegacyConnection,
} from "@md-code/sections/default/data-display/CodeDiff/model/index.js";
import type { FlowInk } from "@md-code/sections/default/report/model/lanes/flow.js";
import type { SnapshotBoard, SnapshotDeps } from "@md-code/sections/default/report/model/pair/snapshot/board.js";
import type { ReportPair } from "@md-code/sections/default/report/model/types.js";

/** Everything the board needs for one pair and one mode, already arranged. */
export interface PairBoardView {
	readonly columns: readonly LegacyColumn[];
	readonly connections: readonly LegacyConnection[];
	/** The width of the corridor after every column but the last. */
	readonly corridor: number;
	/** The columns whose text is NOT source (a tree, a number, a snapshot). */
	readonly plain: ReadonlySet<string>;
	/** Which columns scroll together; a missing group means the default. */
	readonly sync: readonly { readonly columns: readonly string[]; readonly axis: "x" | "y" | "xy" }[];
}

/** What a lanes engine needs to know about the board it draws into. */
export interface PairLanesContext {
	/** The corridor width the reader picked. */
	readonly gutter: number;
	/** The two inks of the control-flow strip, read from the zone theme by the board. */
	readonly ink: FlowInk;
}

/**
 * The engine a report hands in for the modes the core cannot compute by itself.
 *
 * `signature`, `structure`, the AST tree and the control-flow strip are a DOMAIN
 * MATCHER's business: a product that compares ASTs brings the lanes board, a
 * product that compares rendered snapshots brings the five-column board, a
 * product that compares by a LINK TABLE brings the two source columns with the
 * lanes the table names. The section draws them but does not own them, so the
 * functions arrive as props and a report never downloads a board it does not draw.
 */
export interface PairEngine {
	/** `structure`/`a11y`/`styles` on a pair that carries snapshots. */
	snapshot?: (pair: ReportPair, mode: string, deps?: SnapshotDeps) => SnapshotBoard | null;
	/**
	 * Every mode of a pair whose comparison is a LINK TABLE (a component, an
	 * entity): the two source columns with the lanes the table names.
	 */
	board?: (
		pair: ReportPair,
		mode: string,
	) => { readonly columns: readonly LegacyColumn[]; readonly connections: readonly LegacyConnection[] } | null;
	/**
	 * Every mode of a pair compared by CORRESPONDENCE RANGES in the payload (a
	 * util pair): the two source columns, the lanes the payload names, a tree or a
	 * numbered strip in the middle when the mode is `ast`/`controlFlow`.
	 */
	lanes?: (pair: ReportPair, mode: string, context: PairLanesContext) => PairBoardView | null;
}

/** The modes a snapshot pair draws as five columns; every other mode is source. */
export const SNAPSHOT_MODES: ReadonlySet<string> = new Set(["structure", "a11y", "styles"]);
const SNAPSHOT_PLAIN = new Set(["1", "2", "3"]);

/** One connection, in the shape the board's legacy adapter reads. */
export interface LaneLike {
	readonly id?: string;
	readonly tone?: string;
	readonly label?: string | null;
	readonly ends?: readonly { column: string; items: readonly (string | number)[] }[];
	readonly marks?: readonly {
		column: string | number;
		line: string | number;
		from: number;
		to: number;
		ink?: string;
		twin?: { column: string | number; line: string | number; from: number; to: number };
	}[];
}

/** The engine's lanes, in the shape the board's legacy adapter reads. */
export const legacyConnections = (lanes: readonly LaneLike[]): LegacyConnection[] =>
	lanes.map((lane) => ({
		id: lane.id ?? "",
		...(lane.tone === undefined ? {} : { tone: lane.tone }),
		...(lane.label == null ? {} : { label: lane.label }),
		ends: (lane.ends ?? []).map((end) => ({ column: end.column, items: end.items.map(String) })),
		marks: (lane.marks ?? []).map((mark) => ({
			column: String(mark.column),
			line: String(mark.line),
			from: mark.from,
			to: mark.to,
			...(mark.ink === undefined ? {} : { ink: mark.ink }),
			...(mark.twin === undefined
				? {}
				: {
						duplicate: {
							column: String(mark.twin.column),
							line: String(mark.twin.line),
							from: mark.twin.from,
							to: mark.twin.to,
						},
					}),
		})),
	}));

/**
 * One pair, one mode, arranged for the board. `null` when nothing draws it: a
 * report asks for a mode only when its data carries one, and an engine answers
 * only for the boards its domain has.
 */
export const viewOf = (
	pair: ReportPair | null | undefined,
	mode: string,
	gutter: number,
	ink: FlowInk,
	engine?: PairEngine,
	deps?: SnapshotDeps,
): PairBoardView | null => {
	if (!pair) return null;

	// A pair with snapshots is compared on what the framework BUILDS from the
	// component (`structure`, `a11y`) or on its resolved CSS (`styles`): five
	// columns, the middle one a match. The CSS comparison is a matcher rule the
	// section cannot own, so the report hands its own in.
	if (pair.snapshots && engine?.snapshot && SNAPSHOT_MODES.has(mode)) {
		const snapshot = engine.snapshot(pair, mode, deps);
		if (snapshot !== null) {
			return {
				columns: snapshot.columns,
				connections: legacyConnections(snapshot.connections),
				corridor: 70,
				plain: SNAPSHOT_PLAIN,
				sync: [
					{ columns: ["1", "3"], axis: "xy" },
					{ columns: ["0", "4"], axis: "xy" },
					{ columns: ["0", "2", "4"], axis: "y" },
				],
			};
		}
	}

	// A pair whose comparison is a LINK TABLE draws the two source columns with the
	// lanes the table names — the rules of that table are the report's, so they
	// arrive through the engine and a report that compares by correspondence lines
	// downloads none of it.
	const linked = engine?.board?.(pair, mode);
	if (linked) {
		return {
			columns: linked.columns,
			connections: linked.connections,
			corridor: gutter,
			plain: new Set<string>(),
			sync: [{ columns: ["0", "1"], axis: "xy" }],
		};
	}

	return engine?.lanes?.(pair, mode, { gutter, ink }) ?? null;
};
