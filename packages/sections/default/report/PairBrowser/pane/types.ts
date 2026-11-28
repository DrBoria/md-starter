// ── THE PROPS OF THE PAIR PANE ──────────────────────────────────────────────
//
// One payload, two readers: the panel draws the whole open pair, the nav beside
// the board draws only the way out of it. They read the SAME object, so the
// shape is declared once — the nav takes the four fields it uses out of it.

import type { ReactNode } from "react";

import type { SnapshotDeps } from "@md-code/sections/default/report/model/pair/snapshot/board.js";
import type { ReportDecision, ReportFinding, ReportPair } from "@md-code/sections/default/report/model/types.js";
import type { PairTokenize } from "@md-code/sections/default/report/PairBrowser/board/tokens.js";
import type { PairMode } from "@md-code/sections/default/report/PairBrowser/modes.js";
import type { PairNote } from "@md-code/sections/default/report/PairBrowser/pane/legend.js";
import type { PairEngine } from "@md-code/sections/default/report/PairBrowser/view.js";

/** What the open pair needs: the finding, its board payload and the report's own rules. */
export interface PairPanelProps {
	/** The finding on screen; without one the pane says the list is empty. */
	finding?: ReportFinding | null;
	/** The board's payload for that finding, when the run made one. */
	pair?: ReportPair;
	/** The modes this report draws, in reading order. */
	modes: readonly PairMode[];
	/** The link of one finding's page: the member switches and the neighbours. */
	hrefOf: (id: string) => string;
	/** A finding kind or severity key → a key of the nearest zone's status map. */
	statusOf: (key: string) => string | undefined;
	/** The finding before and after this one in the filtered list. */
	prev?: ReportFinding | null;
	next?: ReportFinding | null;
	/** The group this finding's canonical item heads, when it heads one. */
	groupHref?: string;
	/** An extra sentence beside the title. */
	note?: ReactNode;
	/** The engine rules the snapshot boards cannot own (CSS comparison, similarity). */
	snapshotDeps?: SnapshotDeps;
	/** A report's own highlighter. */
	tokenize?: PairTokenize;
	/** The modes the core cannot compute: a report hands its own engine in. */
	engine?: PairEngine;
	/** The caption above the console block; the report's own words. */
	cliNote?: string;
	/** The mode a pair opens on, chosen by the report from the pair's evidence. */
	defaultMode?: (pair: ReportPair | undefined, decision: ReportDecision | null | undefined) => string;
	/** The report's own signature-evidence line for the legend. */
	signatureNote?: (pair: ReportPair | undefined) => PairNote | null;
	/** How the report writes a 0..1 score as a percent. */
	percentOf?: (value: number) => string;
}
