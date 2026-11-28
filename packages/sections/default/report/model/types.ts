// The payload a uniqueness report carries, as the views read it.
//
// The CLI writes one JSON object into the page (`<script id="utils-data">`) and
// the three reports (utils / components / entities uniqueness) differ only in
// their vocabulary, never in the shape of this document — so the shape lives
// here, once, and every screen is typed by it.
//
// Every colour the payload carries (`signals[].color`, `findings[].color`, …) is
// DATA of the report: the views never paint it directly. A view turns a kind or
// a signal key into a key of the nearest zone's `colors.status` map, which is
// how the same document renders in any zone theme (README §3.4).

// The pair's payload shapes live beside the pair's logic and the analysis shapes
// beside the lanes that draw them; the document carries both, so they are named
// here — as types, never as a barrel.
export type {
	PairRange,
	ReportPair,
	ReportPairCell,
	ReportPairColumn,
	ReportPairConnection,
	ReportPairEnd,
	ReportPairNote,
	ReportPairRange,
	ReportPairRow,
	ReportPairRowAnnot,
	ReportPairRowMarks,
	ReportPairSide,
	ReportPairSpan,
} from "@md-code/sections/default/report/model/pair/types.js";
import type { ReportPair } from "@md-code/sections/default/report/model/pair/types.js";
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

/** One named place a finding compares: a local name and where it sits. */
export interface ReportPlace {
	name?: string;
	path?: string;
	line?: number;
}

/**
 * One scored signal in a decision: the document's own signal entry
 * (`ReportSignal`, declared below) plus the numbers the run computed.
 */
export interface ReportDecisionSignal extends ReportSignal {
	score: number;
	weight: number;
	contribution: number;
	/** Whether a gate let this score through. */
	applied?: boolean;
	evidence?: readonly { key?: string; label?: string; value?: string }[];
}

/** The scored decision the report already computed for a finding. */
export interface ReportDecision {
	confidence?: number;
	weights?: Record<string, number>;
	thresholds?: Record<string, number>;
	signals?: readonly ReportDecisionSignal[];
	/** The sentences that explain the score; `tone` is the reason's own key. */
	why?: readonly { text?: string; tone?: string }[];
}

/** One signal the run declares: key, caption, short name, what it measures, its ink. */
export interface ReportSignal {
	key: string;
	label: string;
	short?: string;
	what?: string;
	color?: string;
}

/** One finding: a local item, the canonical item it was matched against, or both. */
export interface ReportFinding {
	id: string;
	code?: string;
	params?: string;
	kind?: string;
	label?: string;
	color?: string;
	severity?: string;
	severityLabel?: string;
	severityColor?: string;
	left?: ReportPlace | null;
	right?: ReportPlace | null;
	confidence?: number;
	clusterConfidence?: number;
	tier?: string;
	message?: string;
	fix?: { text?: string } | null;
	decision?: ReportDecision | null;
	evidence?: readonly { key?: string; label?: string; value?: string }[];
	/** Why a gate set this finding aside: the filter's name and its sentence. */
	dropped?: boolean | { filter?: string; reason?: string };
	/** The function body a finding has no second side to compare with. */
	body?: string;
	/** A cluster's per-member switches: one link per absorbed item. */
	clusterMembers?: readonly ReportClusterMember[];
	members?: readonly ReportMember[];
	clusterPair?: boolean;
	hasPair?: boolean;
	pairId?: string;
}

/** One switchable member of a cluster finding, as the pair screen lists it. */
export interface ReportClusterMember extends ReportPlace {
	id: string;
	confidence?: number;
}

/** One member of a cluster: a local item the cluster absorbed. */
export interface ReportMember extends ReportPlace {
	findingId?: string;
	confidence?: number;
}

/** One similarity group: a canonical item and everything that matched it. */
export interface ReportGroup {
	id: string;
	name: string;
	kind?: string;
	count: number;
	duplicates?: number;
	maxConfidence?: number;
	minConfidence?: number;
	canonical?: ReportPlace | null;
	findingIds: readonly string[];
	members: readonly ReportMember[];
}

/** One node of the by-folder tree. */
export interface ReportFolder {
	path: string;
	name: string;
	depth: number;
	counts?: Record<string, number>;
	findings?: readonly string[];
	children?: readonly ReportFolder[];
}

/** The run's counters. Products read the ones their domain has. */
export interface ReportStats {
	findings: number;
	errors?: number;
	warnings?: number;
	parts?: number;
	missing?: number;
	clusters?: number;
	trash?: number;
	dropped?: number;
	pairs: number;
	groups: number;
	folders: number;
	[key: string]: number | undefined;
}

/** Where the run came from and how it was configured. */
export interface ReportMeta {
	tool?: string;
	version?: string;
	repoName?: string;
	repoRoot?: string;
	generatedAt?: string;
	catalogPath?: string;
	filesScanned?: number;
	appCount?: number;
	canonCount?: number;
	entityCount?: number;
}

/** The whole report document. */
export interface ReportData {
	meta: ReportMeta;
	stats: ReportStats;
	byKind: readonly { value: string; count: number }[];
	signals?: readonly ReportSignal[];
	findings: readonly ReportFinding[];
	pairs: readonly ReportPair[];
	groups: readonly ReportGroup[];
	folders: ReportFolder;
	decisions?: { weights?: Record<string, number>; thresholds?: Record<string, number> };
}

/** One count per kind, as the payload reports them. */
export type KindCount = ReportData["byKind"][number];
