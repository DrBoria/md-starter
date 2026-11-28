// ── THE ANALYSIS, AS THE PAYLOAD CARRIES IT ─────────────────────────────────
//
// What the groups that do not draw plain rows report: the names a signature pair
// declares and where they are written, the pieces an AST comparison counted, the
// declaration window the signature tab folds to, the numbered control-flow steps,
// and the DOM each side of a component builds.
//
// DATA shapes only — no view reads a colour, a pixel or a metric from them.

/** A name the pair declares, and where it is written on its side. */
export interface ReportNameSite {
	line: number;
	column: number;
	columnEnd?: number;
	name: string;
	kind?: string;
	/** What kind of name this is, as a reader would call it. */
	label?: string;
	/** The declaration form (`function`, `get`, `() =>`) when the site has one. */
	head?: { line: number; column: number; columnEnd: number } | null;
}

/** One row of a side's snapshot: a node of the expanded tree, or what it announces. */
export interface ReportSnapshotRow {
	id: string;
	text: string;
	line?: string | null;
	tag?: string;
	/** The root usage name the reader wrote (`Button`), never a deep library name. */
	codeName?: string | null;
	codeLine?: string | null;
	/** How the node was reached (the component that rendered it), when the run knew. */
	via?: string | null;
	depth?: number;
	/** The resolved CSS of the node, as the browser computed it. */
	css?: Readonly<Record<string, string>>;
	role?: string | null;
	name?: string | null;
}

/** One side's snapshot: the expanded HTML, and the screen-reader view of it. */
export interface ReportSnapshot {
	html?: readonly ReportSnapshotRow[];
	reader?: readonly ReportSnapshotRow[];
	available?: boolean;
}

/** One part of a declaration, as the signature matcher named it. */
export interface ReportDeclarationPart {
	index: number;
	label: string;
	from: number;
	to: number;
}

/** The declaration window the signature tab folds to. */
export interface ReportDeclaration {
	/** `declaration` when the span declares something, `code` when it does not. */
	kind?: string;
	/** The last row of the declaration, the SAME for both sides. */
	end: number;
	parts?: readonly ReportDeclarationPart[];
	/** One label per row, from the matcher. */
	labels?: readonly (string | null)[];
}

/** Where one control-flow step is written. */
export interface ReportFlowSite {
	line: number;
	column?: number | null;
	columnEnd?: number | null;
	endLine?: number | null;
}

/** One numbered step of the control-flow tab. */
export interface ReportFlowStep {
	id: string;
	text: string;
	kind: string;
	left: string;
	right: string;
	leftStep?: ReportFlowSite | null;
	rightStep?: ReportFlowSite | null;
}

/** The name evidence the decision maker sent with a signature pair. */
export interface ReportPairNames {
	/** How much of the two signatures' names coincide, 0..1. */
	score?: number;
	common?: readonly string[];
	/** The names that have a lane on BOTH sides, as opposed to merely `common`. */
	matched?: readonly string[];
	words?: { common?: readonly string[] };
	sites?: { left?: readonly ReportNameSite[]; right?: readonly ReportNameSite[] };
	wordSites?: { left?: readonly ReportNameSite[]; right?: readonly ReportNameSite[] };
	byColumn?: readonly (readonly ReportNameSite[])[];
	byColumnWords?: readonly (readonly ReportNameSite[])[];
}

/** One node of an AST tree, in the payload's positional form. */
export type ReportAstNode = readonly [
	kind: string,
	label: unknown,
	block: number | null,
	kids: readonly ReportAstNode[] | null,
	start: number,
	end: number,
	syntax: string | null,
	column: number | null,
	columnEnd: number | null,
	matched: 0 | 1,
];

/** One piece the AST comparison counted: its form and what it was worth. */
export interface ReportAstBlock {
	index: number;
	form: string;
	percent: number | null;
}

/** One compared piece that did not correspond; `oneSided` pieces have no counterpart. */
export interface ReportAstUnmatched {
	index: number;
	form: string;
	oneSided?: boolean;
}

/** What the AST group compared, on both sides and in totals. */
export interface ReportPairAst {
	left?: ReportAstNode | null;
	right?: ReportAstNode | null;
	blocks?: readonly ReportAstBlock[];
	unmatched?: readonly ReportAstUnmatched[];
}

/** What the pair was analysed with, keyed by the group that analysed it. */
export interface ReportPairAnalysis {
	signature?: { names?: ReportPairNames; name?: ReportPairName };
	ast?: ReportPairAst;
}

/**
 * The name evidence of a pair whose signature group compares the two NAMES as
 * token sets: how much the tokens coincide, and the tokens themselves. A payload
 * that sends the per-site shape above leaves this absent.
 */
export interface ReportPairName {
	/** How much of the two names coincide, 0..1. */
	score?: number;
	/** The tokens both names are built from. */
	common?: readonly string[];
}
