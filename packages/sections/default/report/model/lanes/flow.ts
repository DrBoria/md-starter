// ── THE ORDER, IN THE MIDDLE ────────────────────────────────────────────────
//
// Control flow compares ONE sequence: the same steps in the same order on both
// sides, so the number belongs in the MIDDLE of the board, written once. The
// payload hands the steps over already positioned — `leftStep`/`rightStep` say
// where each `const`, `new`, `if` and `return` starts — so this module only
// arranges them: a middle column of numbers, one ribbon per step, and the ranges
// the code columns underline.
//
// The two inks of a step row are the caller's: a model states the pieces, the
// zone theme says what they look like (README §3.4/§5).

import type { LaneConnection } from "@md-code/sections/default/report/model/lanes/correspondence.js";
import type { PaintedColumn, PaintedMark } from "@md-code/sections/default/report/model/pair/marks.js";
import type { PairRange, ReportFlowStep, ReportPair } from "@md-code/sections/default/report/model/types.js";

/** The column id of the step numbers: a caption strip between the two sides. */
export const FLOW_COLUMN = "2";

/** The two inks one step row is painted with: its sentence and its kind. */
export interface FlowInk {
	readonly text: string;
	readonly dim: string;
}

/** The control-flow tab's middle column, its ribbons and its per-row ranges. */
export interface FlowView {
	/** The numbered strip; `null` when the pair has no numbered steps. */
	readonly column: PaintedColumn | null;
	readonly connections: readonly LaneConnection[];
	/** The ranges of one code column, keyed by the line a row is addressed by. */
	readonly marksAt: (column: string) => (line: string | number | undefined) => readonly PaintedMark[];
}

const keyOf = (column: string, line: string): string => `${column}\u0000${line}`;

/**
 * The steps of one pair, arranged for the board: one row and one ribbon per step,
 * twin ranges between the two sides, and the ranges of every construct the step
 * is about. A step that spans several lines covers the rest of its first line,
 * so the word a reader points at is still inside the range.
 */
export const flowOf = (pair: ReportPair | null | undefined, chosen: Set<string>, ink: FlowInk): FlowView => {
	const steps: readonly ReportFlowStep[] = pair?.flowNumbers ?? [];
	const byLine = new Map<string, PaintedMark[]>();
	const byStep = new Map<string, PairRange[]>();

	for (const step of steps) {
		const made: Record<string, PairRange> = {};
		for (const [column, at] of [
			["0", step.leftStep],
			["1", step.rightStep],
		] as const) {
			if (at == null) continue;
			const from = Number(at.column) - 1;
			const to = at.endLine != null ? Number.MAX_SAFE_INTEGER : Number(at.columnEnd);
			if (!Number.isFinite(from) || Number.isNaN(to) || to <= from) continue;
			made[column] = { column, line: String(at.line), from, to };
		}

		// THE STEP IS A PAIR: `const` here is the `const` over there, so each range
		// carries the other one. Hovering it lights both, not only one side.
		const left = made["0"];
		const right = made["1"];
		if (left !== undefined && right !== undefined) {
			left.twin = { column: right.column, line: right.line, from: right.from, to: right.to };
			right.twin = { column: left.column, line: left.line, from: left.from, to: left.to };
		}

		const ranges: PairRange[] = [];
		for (const range of Object.values(made)) {
			const key = keyOf(range.column, range.line);
			byLine.set(key, [...(byLine.get(key) ?? []), range]);
			ranges.push(range);
		}
		byStep.set(step.id, ranges);
	}

	// ONE STEP, ONE ROW, ONE RIBBON: `const x = new Y()` is a `var` AND a `new`, and
	// packing both numbers into the row of one code line would make a reader count two
	// constructs on one line. The middle number is extra context, but the correspondence
	// itself is the same single pair every other lane carries.
	const connections: LaneConnection[] = steps.map((step) => ({
		id: `flow:${step.id}`,
		tone: "same",
		label: null,
		ends: [
			{ column: "0", items: [String(step.left)] },
			{ column: FLOW_COLUMN, items: [step.id] },
			{ column: "1", items: [String(step.right)] },
		],
		segments: [{ left: [String(step.left)], right: [String(step.right)] }],
		marks: byStep.get(step.id) ?? [],
	}));
	for (const step of steps) chosen.add(keyOf(FLOW_COLUMN, step.id));

	const column: PaintedColumn | null =
		steps.length === 0
			? null
			: {
					id: FLOW_COLUMN,
					kind: "items",
					mirrored: false,
					// A FIXED narrow strip: the numbers are a caption, and every pixel it takes is
					// a pixel the code loses. It has its OWN ids (a number is not a line), because
					// the ribbons name them.
					width: 160,
					items: steps.map((step) => ({
						id: step.id,
						text: "",
						segments: [
							{ text: step.text, ink: ink.text },
							{ text: ` ${step.kind}`, ink: ink.dim },
						],
					})),
				};

	return {
		column,
		connections,
		marksAt: (column_) => (line) => byLine.get(keyOf(column_, String(line))) ?? [],
	};
};
