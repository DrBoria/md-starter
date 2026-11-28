// ── THE PAIR, AS THE PAYLOAD CARRIES IT ─────────────────────────────────────
//
// One finding drawn as two sides: the rows the payload prepared, the lanes that
// join them, the name evidence the signature group compared, and the analysis
// each group reports. These are DATA shapes only — no view reads a colour, a
// pixel or a metric from them.

import type { ReportPlace } from "@md-code/sections/default/report/model/types.js";
import type {
	ReportDeclaration,
	ReportFlowStep,
	ReportPairAnalysis,
	ReportSnapshot,
} from "@md-code/sections/default/report/model/lanes/types.js";
import type { Counter } from "@md-code/sections/default/data-display/CodeDiff/rows/types.js";
import type { MemberLink } from "@md-code/sections/default/data-display/CodeDiff/model/index.js";

/** One side of a drawn pair: where it sits, and the lines themselves. */
export interface ReportPairSide extends ReportPlace {
	text?: string;
	words?: readonly { text: string }[];
	startLine?: number;
	lines?: readonly string[];
}

/** One drawn diff: the finding it belongs to and the two sides of the pair. */
export interface ReportPair {
	findingId: string;
	id?: string;
	kind?: string;
	left?: ReportPairSide;
	right?: ReportPairSide;
	columns?: readonly ReportPairColumn[];
	/** The members each signal's lanes join, keyed by signal. */
	links?: Record<string, readonly MemberLink[]>;
	/** The rows the payload prepared; `pair.columns` says how they are split. */
	rows?: readonly ReportPairRow[];
	/** What the analysis found, per group. */
	analysis?: ReportPairAnalysis;
	/** What the framework BUILDS from each side: the expanded DOM, and what a screen reader hears. */
	snapshots?: { left?: ReportSnapshot; right?: ReportSnapshot };
	/** The signature group's lanes. */
	connections?: readonly ReportPairConnection[];
	/** The structure group's lanes. */
	structureConnections?: readonly ReportPairConnection[];
	/** The control-flow group's lanes. */
	controlFlowConnections?: readonly ReportPairConnection[];
	/** How the signature matcher read the declaration window. */
	declaration?: ReportDeclaration | null;
	/** The numbered steps of the control-flow tab: one row of the middle column each. */
	flowNumbers?: readonly ReportFlowStep[];
	/** A row's own tone, when it breaks the lane it belongs to, by column index. */
	rowTones?: readonly Record<string, string>[];
	/** The counters the tabs print above their rows, by group and column. */
	notes?: Record<string, Record<string, Record<string, readonly ReportPairNote[]>>>;
	/** What the terminal prints for this pair: rendered verbatim, never rebuilt. */
	cli?: string;
	[key: string]: unknown;
}

/** One column of a drawn pair (a local side, a canonical side, …). */
export interface ReportPairColumn {
	path?: string;
	items?: readonly { id?: string; plate?: string; text: string; marks?: readonly string[] }[];
}

/** One half of a pair row: how the side is addressed and what it says. */
export interface ReportPairCell {
	no?: number | string;
	text?: string;
	words?: readonly { readonly text: string }[];
}

/** What one comparison group says about a row: it agrees, or it does not. */
export interface ReportPairRowMarks {
	signature?: string;
	structure?: string;
	ast?: string;
	controlFlow?: string;
}

/** The raw material each group can point at INSIDE one row. */
export interface ReportPairRowAnnot {
	structure?: { left?: readonly string[]; right?: readonly string[] };
	flow?: { left?: readonly string[]; right?: readonly string[] };
	ast?: { left?: string; right?: string };
	signature?: { left?: string | null; right?: string | null };
}

export interface ReportPairRow {
	type?: string;
	/** The left side's cell, as the lenses read it (`row.left.no`). */
	left?: ReportPairCell | null;
	/** The right side's cell. */
	right?: ReportPairCell | null;
	cells?: readonly (ReportPairCell | null | undefined)[];
	rows?: readonly ReportPairRow[];
	/** What each group says about this row. */
	marks?: ReportPairRowMarks;
	/** What each group can point at in this row. */
	annot?: ReportPairRowAnnot;
}

/** A number the tab counts with, positioned inside its row. The CodeDiff rows count
 *  with the same shape, so the declaration lives there and the payload borrows it. */
export type ReportPairNote = Counter;

/** One end of a lane: the column it sits in and the row ids it joins there. */
export interface ReportPairEnd {
	column: string;
	items: readonly (string | number)[];
}

/** A contiguous correspondence: the rows it claims on each side. */
export interface ReportPairSpan {
	left?: readonly (string | number)[];
	right?: readonly (string | number)[];
}

/** A character range the data located: column, row, half-open offsets. */
export interface ReportPairRange {
	column: string;
	line: string | number;
	from: number;
	to: number;
	/** The same construct on the other side. */
	twin?: { column: string; line: string | number; from: number; to: number };
	/** The DIFFERENCE channel: the same hue, outlined. */
	strong?: boolean;
}

/**
 * One painted range: the column and row it sits on, its half-open offsets and the
 * same construct on the other side when a lane pairs it. Every board that paints
 * lanes — AST, snapshot, control flow, names — spells a range this way, so the
 * shape is declared once, here, and the lane modules borrow it.
 */
export interface PairRange {
	column: string;
	line: string;
	from: number;
	to: number;
	/** The same construct on the other side of the lane. */
	twin?: { column: string; line: string; from: number; to: number };
}

/** One lane the data drew: the rows it joins, its ranges, its segments. */
export interface ReportPairConnection {
	connectionId?: string;
	label?: string | null;
	tone?: string;
	ends: readonly ReportPairEnd[];
	marks?: readonly ReportPairRange[];
	segments?: readonly ReportPairSpan[];
}

// The analysis shapes belong to the lanes that draw them, so they are declared
// beside those lanes — re-exported here because they are part of the PAIR payload.
export type {
	ReportAstBlock,
	ReportAstNode,
	ReportAstUnmatched,
	ReportDeclaration,
	ReportDeclarationPart,
	ReportFlowSite,
	ReportFlowStep,
	ReportNameSite,
	ReportPairAnalysis,
	ReportPairAst,
	ReportPairNames,
	ReportSnapshot,
	ReportSnapshotRow,
} from "@md-code/sections/default/report/model/lanes/types.js";
